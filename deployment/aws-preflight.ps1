param(
    [Parameter(Mandatory)]
    [string]$Profile,

    [Parameter(Mandatory)]
    [string]$Region,

    [string]$InferenceProfileId = 'apac.amazon.nova-lite-v1:0'
)

$ErrorActionPreference = 'Stop'

$aws = Get-Command aws -ErrorAction SilentlyContinue
if (-not $aws) {
    throw 'AWS CLI is not available on PATH.'
}

Write-Host "Checking AWS identity..."
$identityJson = aws sts get-caller-identity --profile $Profile --region $Region --output json
if ($LASTEXITCODE -ne 0) {
    throw 'AWS identity check failed.'
}
$identity = $identityJson | ConvertFrom-Json
Write-Host "AWS account: $($identity.Account)"

$profiles = aws bedrock list-inference-profiles --profile $Profile --region $Region --query "inferenceProfileSummaries[?inferenceProfileId=='$InferenceProfileId' && status=='ACTIVE'].inferenceProfileId" --output text
if ($LASTEXITCODE -ne 0) {
    throw 'Bedrock inference-profile check failed.'
}
if ($profiles -ne $InferenceProfileId) {
    throw "Active inference profile '$InferenceProfileId' is not available in $Region."
}

Write-Host "Preflight passed. Profile=$Profile Region=$Region InferenceProfile=$InferenceProfileId"
