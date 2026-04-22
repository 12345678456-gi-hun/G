// Vercel deployment API route
import { NextRequest, NextResponse } from 'next/server';

const VERCEL_API = 'https://api.vercel.com';

export async function POST(req: NextRequest) {
  const token = process.env.VERCEL_TOKEN;
  if (!token) {
    return NextResponse.json({ error: 'VERCEL_TOKEN not configured. Please add it to your environment variables.' }, { status: 500 });
  }

  const body = await req.json();
  const { action, htmlContent, deploymentId, projectName } = body;

  const safeName = (projectName || 'compile-site')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50);

  if (action === 'deploy' || action === 'update') {
    try {
      // Create a new deployment with the HTML file
      const deployPayload = {
        name: safeName,
        files: [
          {
            file: 'index.html',
            data: htmlContent,
          },
        ],
        projectSettings: {
          framework: null,
        },
        target: 'production',
      };

      const deployRes = await fetch(`${VERCEL_API}/v13/deployments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(deployPayload),
      });

      const deployData = await deployRes.json();

      if (!deployRes.ok) {
        return NextResponse.json(
          { error: deployData?.error?.message || 'Deployment failed', details: deployData },
          { status: deployRes.status }
        );
      }

      return NextResponse.json({
        deploymentId: deployData.id,
        url: deployData.url ? `https://${deployData.url}` : null,
        state: deployData.readyState || deployData.status,
        name: deployData.name,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  if (action === 'status') {
    if (!deploymentId) {
      return NextResponse.json({ error: 'deploymentId required' }, { status: 400 });
    }
    try {
      const statusRes = await fetch(`${VERCEL_API}/v13/deployments/${deploymentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const statusData = await statusRes.json();
      return NextResponse.json({
        state: statusData.readyState || statusData.status,
        url: statusData.url ? `https://${statusData.url}` : null,
        deploymentId: statusData.id,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
