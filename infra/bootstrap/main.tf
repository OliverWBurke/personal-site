terraform {
  required_version = ">= 1.14"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Uncomment after the first apply, then run `terraform init -migrate-state`.
  # backend "s3" {
  #   bucket       = "oliverburke-uk-tfstate"
  #   key          = "bootstrap/terraform.tfstate"
  #   region       = "eu-west-2"
  #   use_lockfile = true
  # }
}

provider "aws" {
  region  = "eu-west-2"
  profile = "personal-site-admin"

  default_tags {
    tags = { Project = "personal-site" }
  }
}

# All set in terraform.tfvars, which is not committed.
variable "github_subject" {
  description = "Start of the repo's OIDC subject: repo:<owner>@<owner-id>/<repo>@<repo-id>"
  type        = string
}

variable "alert_email" {
  description = "Address for the budget alert"
  type        = string
}

variable "cooklog_arns" {
  description = "Cooklog's certificates and CloudFront resources, which CI must not touch"
  type        = list(string)

  validation {
    condition     = length(var.cooklog_arns) > 0
    error_message = "List Cooklog's ARNs, or CI could change them."
  }
}

data "aws_caller_identity" "current" {}

locals {
  site_bucket_arn = "arn:aws:s3:::oliverburke-uk-site"

  # Role name => the only OIDC subject that may assume it.
  roles = {
    personal-site-infra-plan  = "${var.github_subject}:pull_request"
    personal-site-infra-apply = "${var.github_subject}:environment:prod-infra"
    personal-site-deploy      = "${var.github_subject}:environment:prod-site"
  }
}

# --- Terraform state ---------------------------------------------------------

resource "aws_s3_bucket" "tf_state" {
  bucket = "oliverburke-uk-tfstate"

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "tf_state" {
  bucket = aws_s3_bucket.tf_state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "tf_state" {
  bucket                  = aws_s3_bucket.tf_state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# --- DNS zone ----------------------------------------------------------------

# Here rather than in infra/site, so the roles below can be limited to it.
resource "aws_route53_zone" "main" {
  name = "oliverburke.uk"

  # Recreating the zone changes its name servers and takes the domain down.
  lifecycle {
    prevent_destroy = true
  }
}

output "name_servers" {
  value = aws_route53_zone.main.name_servers
}

# --- GitHub Actions roles ----------------------------------------------------

# One per account, and Cooklog's Terraform owns it.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "assume" {
  for_each = local.roles

  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [each.value]
    }
  }
}

resource "aws_iam_role" "github" {
  for_each = local.roles

  name               = each.key
  assume_role_policy = data.aws_iam_policy_document.assume[each.key].json
}

# Reads that both infra roles need.
data "aws_iam_policy_document" "read" {
  statement {
    actions = [
      "acm:Describe*", "acm:Get*", "acm:List*",
      "cloudfront:Describe*", "cloudfront:Get*", "cloudfront:List*",
      "route53:GetChange", "route53:ListHostedZones", "route53:ListHostedZonesByName",
    ]
    resources = ["*"]
  }
  statement {
    actions   = ["route53:GetHostedZone", "route53:List*"]
    resources = [aws_route53_zone.main.arn]
  }
  statement {
    actions   = ["s3:Get*", "s3:List*"]
    resources = [local.site_bucket_arn]
  }
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.tf_state.arn]
  }
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.tf_state.arn}/site/*"]
  }
}

# A deny always wins, so this holds whatever else a role is allowed.
data "aws_iam_policy_document" "protect_cooklog" {
  statement {
    effect    = "Deny"
    actions   = ["*"]
    resources = var.cooklog_arns
  }
}

# Plan runs with -lock=false, so read access is all it needs.
resource "aws_iam_role_policy" "plan" {
  role   = aws_iam_role.github["personal-site-infra-plan"].id
  policy = data.aws_iam_policy_document.read.json
}

# No IAM permissions: roles change only in this stack, which is applied locally.
data "aws_iam_policy_document" "apply" {
  source_policy_documents = [
    data.aws_iam_policy_document.read.json,
    data.aws_iam_policy_document.protect_cooklog.json,
  ]

  statement {
    actions   = ["acm:*", "cloudfront:*"]
    resources = ["*"]
  }
  statement {
    actions   = ["route53:ChangeResourceRecordSets"]
    resources = [aws_route53_zone.main.arn]
  }
  statement {
    actions   = ["s3:*"]
    resources = [local.site_bucket_arn]
  }
  statement {
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.tf_state.arn}/site/*"]
  }
}

resource "aws_iam_role_policy" "apply" {
  role   = aws_iam_role.github["personal-site-infra-apply"].id
  policy = data.aws_iam_policy_document.apply.json
}

data "aws_iam_policy_document" "deploy" {
  source_policy_documents = [data.aws_iam_policy_document.protect_cooklog.json]

  statement {
    actions   = ["s3:ListBucket"]
    resources = [local.site_bucket_arn]
  }
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${local.site_bucket_arn}/*"]
  }
  statement {
    actions   = ["cloudfront:CreateInvalidation"]
    resources = ["arn:aws:cloudfront::${data.aws_caller_identity.current.account_id}:distribution/*"]
  }
}

resource "aws_iam_role_policy" "deploy" {
  role   = aws_iam_role.github["personal-site-deploy"].id
  policy = data.aws_iam_policy_document.deploy.json
}

output "role_arns" {
  value = { for name, role in aws_iam_role.github : name => role.arn }
}

# --- Cost alert --------------------------------------------------------------

resource "aws_budgets_budget" "monthly" {
  name         = "personal-site-monthly"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Counts nothing until Project is activated as a cost allocation tag.
  cost_filter {
    name   = "TagKeyValue"
    values = ["user:Project$personal-site"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}
