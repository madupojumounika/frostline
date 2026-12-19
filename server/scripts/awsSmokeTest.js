import { classifyCitizenRequest } from '../src/services/cloud/bedrockService.js';
import { env } from '../src/config/env.js';

if (process.env.AWS_SMOKE_TEST !== 'CONFIRM') {
  console.log('AWS smoke test skipped. Set AWS_SMOKE_TEST=CONFIRM only after explicit approval.');
  process.exit(0);
}

async function main() {
  if (!env.awsRegion) throw new Error('AWS_REGION is required.');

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
    console.log(JSON.stringify({ bedrock: result.source }));
  }

  console.log(JSON.stringify({
    smokeTest: 'No resources were created or notification was sent',
    checkedRegion: env.awsRegion,
  }));
}

main().catch((error) => {
  console.error(JSON.stringify({
    smokeTest: 'failed',
    errorCategory: error?.name || 'unknown',
  }));
  process.exit(1);
});
