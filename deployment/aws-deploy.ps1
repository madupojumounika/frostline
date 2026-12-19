param(
    [Parameter(Mandatory)]
    [string]$BucketName,

    [Parameter(Mandatory)]
    [string]$EventBusName,

    [Parameter(Mandatory)]
    [string]$SnsTopicName,

    [Parameter(Mandatory)]
    [string]$Profile,

    [Parameter(Mandatory)]
    [string]$Region,

    [switch]$ConfirmCreateResources
)

$ErrorActionPreference = 'Stop'
$stackName = 'frostline-demo'
$template = Join-Path $PSScriptRoot 'cloudformation.yaml'

if (-not $ConfirmCreateResources) {
    throw 'This creates an S3 bucket, EventBridge bus, and SNS topic. Obtain approval, then pass -ConfirmCreateResources.'
}

$identityJson = aws sts get-caller-identity --profile $Profile --region $Region --output json
if ($LASTEXITCODE -ne 0) {
    throw 'AWS identity check failed.'
}
$identity = $identityJson | ConvertFrom-Json
Write-Host "Target account: $($identity.Account)"

Write-Host "Deploying Frostline AWS resources in $Region using profile $Profile..."
aws cloudformation deploy `
    --profile $Profile `
    --region $Region `
    --stack-name $stackName `
    --template-file $template `
    --parameter-overrides `
        BucketName=$BucketName `
        EventBusName=$EventBusName `
        SnsTopicName=$SnsTopicName `
    --no-fail-on-empty-changeset
if ($LASTEXITCODE -ne 0) {
    throw 'CloudFormation deployment failed.'
}

Write-Host "Stack outputs:"
aws cloudformation describe-stacks `
    --profile $Profile `
    --region $Region `
    --stack-name $stackName `
    --query 'Stacks[0].Outputs'
if ($LASTEXITCODE -ne 0) {
    throw 'Unable to read CloudFormation stack outputs.'
}
