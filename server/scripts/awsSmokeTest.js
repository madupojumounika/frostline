import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';
import { SNSClient, GetTopicAttributesCommand } from '@aws-sdk/client-sns';
import { EventBridgeClient, DescribeEventBusCommand } from '@aws-sdk/client-eventbridge';
import { classifyCitizenRequest } from '../src/services/cloud/bedrockService.js';
import { env } from '../src/config/env.js';

if (process.env.AWS_SMOKE_TEST !== 'CONFIRM') {
  console.log('AWS smoke test skipped. Set AWS_SMOKE_TEST=CONFIRM only after explicit approval.');
  process.exit(0);
}

async function main() {
  if (!env.awsRegion) throw new Error('AWS_REGION is required.');

  const report = {
    smokeTest: 'No resources were created or notification was sent',
    checkedRegion: env.awsRegion,
    bedrock: 'skipped',
    s3: 'skipped',
    sns: 'skipped',
    eventBridge: 'skipped',
  };

  if (process.env.AWS_SMOKE_BEDROCK === 'CONFIRM') {
    if (!env.awsUseBedrock || !env.bedrockModelId) {
      throw new Error('Bedrock must be configured for this smoke test.');
    }

    const result = await classifyCitizenRequest({
      description: 'Fictional demo request for two people needing blankets.',
      peopleCount: 2,
      category: 'blankets',
      requiredSupplies: { blankets: 2 },
    });
    if (result.source !== 'bedrock') {
      throw new Error('Bedrock did not return a live classification.');
    }
    report.bedrock = result.source;
  }

  if (process.env.AWS_SMOKE_S3 === 'CONFIRM') {
    if (!env.awsUseS3 || !env.s3BucketName) {
      throw new Error('S3 must be configured for this smoke test.');
    }
    const s3Client = new S3Client({ region: env.awsRegion });
    await s3Client.send(new HeadBucketCommand({ Bucket: env.s3BucketName }));
    report.s3 = 'accessible';
  }

  if (process.env.AWS_SMOKE_SNS === 'CONFIRM') {
    if (env.notificationProvider !== 'sns' || !env.snsTopicArn) {
      throw new Error('SNS must be configured for this smoke test.');
    }
    const snsClient = new SNSClient({ region: env.awsRegion });
    await snsClient.send(new GetTopicAttributesCommand({ TopicArn: env.snsTopicArn }));
    report.sns = 'accessible';
  }

  if (process.env.AWS_SMOKE_EVENTBRIDGE === 'CONFIRM') {
    if (env.eventBusProvider !== 'eventbridge' || !env.eventBusName) {
      throw new Error('EventBridge must be configured for this smoke test.');
    }
    const ebClient = new EventBridgeClient({ region: env.awsRegion });
    await ebClient.send(new DescribeEventBusCommand({ Name: env.eventBusName }));
    report.eventBridge = 'accessible';
  }

  console.log(JSON.stringify(report));
}

main().catch((error) => {
  console.error(JSON.stringify({
    smokeTest: 'failed',
    errorCategory: error?.name || 'unknown',
  }));
  process.exit(1);
});
