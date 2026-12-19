# Frostline project instructions

Keep existing Frostline behavior and architecture. Do not create AWS resources or change IAM/cloud configuration without explicit approval.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience uses AWS projects and social-provider sign-in.

## Terminology

- Say "project" instead of "account".
- Say "team member" instead of "IAM user".
- Say "AWS Settings" for project, billing, team member, and spend-limit management.
- The AWS login profile for this workspace is `frostline`.

## Regional constraints

- Use the project-selected Region for Regional resources.
- Do not create Regional resources in another Region.
- CloudFront and certain global services may use `us-east-1`, but Lambda, API Gateway, and other Regional resources must use the project-selected Region.
- Do not create Lambda@Edge or CloudFormation StackSets.
- Do not assume cross-Region resource replication or routing.
- Human team-member and IAM permission management is controlled by AWS Settings.

## AWS project operations

- For AWS development, configuration, migration, debugging, SDK work, or AWS service questions, consult the AWS MCP documentation and matching AWS skills first.
- AWS MCP profile: `frostline`.
- Before AWS actions, verify credentials with `aws sts get-caller-identity --profile frostline --region us-east-1`.
- Confirm the project Region in AWS Settings if it is uncertain.
- Check spend-limit and project-plan state before infrastructure work if the project unexpectedly returns access-denied errors or resources become inaccessible.
- Ask to clean up successfully created resources or keep them only when the user requests deployment.

## Help level: MEDIUM

- Execute the requested AWS work.
- Ask up to two clarifying questions if an ambiguity or potential security issue is present.
- Do not repeat dismissed questions or suggestions.
- Do not explain trade-offs or alternatives unless the user asks.
<!-- END AWS Agent Toolkit rules -->
