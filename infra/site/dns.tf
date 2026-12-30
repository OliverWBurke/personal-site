# Created in infra/bootstrap.
data "aws_route53_zone" "main" {
  name = local.domain
}

# Records that were at GoDaddy when the domain moved here.
locals {
  existing_records = {
    # Delegates cooklog.oliverburke.uk to Cooklog's own zone.
    cooklog = {
      name = "cooklog", type = "NS", ttl = 600
      records = [
        "ns-193.awsdns-24.com.",
        "ns-916.awsdns-50.net.",
        "ns-1125.awsdns-12.org.",
        "ns-1679.awsdns-17.co.uk.",
      ]
    }

    # Forwards email to the address in the TXT record.
    mx = {
      name = "", type = "MX", ttl = 3600
      records = [
        "10 mx1.forwardemail.net.",
        "10 mx2.forwardemail.net.",
      ]
    }
    forward_email = {
      name    = "", type = "TXT", ttl = 3600
      records = ["forward-email=oliverwburke@gmail.com"]
    }

    # Temporary: the old site, until this one goes live.
    old_apex = { # GoDaddy's servers, which redirect to www
      name    = "", type = "A", ttl = 300
      records = ["3.33.152.147", "15.197.142.173"]
    }
    old_www = {
      name    = "www", type = "CNAME", ttl = 300
      records = ["webapp-746632.pythonanywhere.com."]
    }
  }
}

resource "aws_route53_record" "existing" {
  for_each = local.existing_records

  zone_id = data.aws_route53_zone.main.zone_id
  name    = trimprefix("${each.value.name}.${local.domain}", ".")
  type    = each.value.type
  ttl     = each.value.ttl
  records = each.value.records
}

resource "aws_acm_certificate" "site" {
  provider = aws.us_east_1

  domain_name               = local.domain
  subject_alternative_names = ["www.${local.domain}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "validation" {
  for_each = {
    for option in aws_acm_certificate.site.domain_validation_options :
    option.domain_name => option
  }

  zone_id = data.aws_route53_zone.main.zone_id
  name    = each.value.resource_record_name
  type    = each.value.resource_record_type
  ttl     = 60
  records = [each.value.resource_record_value]
}

resource "aws_acm_certificate_validation" "site" {
  provider = aws.us_east_1

  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [for record in aws_route53_record.validation : record.fqdn]
}
