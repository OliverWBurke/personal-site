# 0001: Share the Cooklog AWS account

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The first draft of the [design](../personal-site-design.md) gave this site its own AWS account, so that nothing here could affect Cooklog. That means a second root user to secure, a second bill and a second account to look after, for one small static site.

## Decision

Host the site in the AWS account that already runs Cooklog, with a separate `personal-site-admin` IAM user and separate GitHub roles.

## Alternatives

- **A separate, standalone account.** The strongest isolation, but more setup and upkeep than this site justifies.
- **A separate account linked through AWS Organizations.** One bill, but Cooklog's account would become the management account, where AWS [advises against running workloads](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html).

## Consequences

- One bill, and no second root user to secure.
- The account no longer separates the two projects, so IAM has to. This site's GitHub roles are limited to its own resources where possible, and denied access to a list of Cooklog's certificates and CloudFront resources. That list needs updating when Cooklog gains more.
- `personal-site-admin` has admin rights, so a mistake made with it can still affect Cooklog.
- The DNS zone is created in the bootstrap instead of by CI, so CI can be limited to it.
- This project depends on the GitHub OIDC provider in Cooklog's Terraform.
- The budget filters by tag, because the account's total includes Cooklog.
- Moving to a separate account later would mean recreating everything, including the DNS zone.
