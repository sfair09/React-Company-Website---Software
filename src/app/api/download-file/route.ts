import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSecret } from '@/utils/secrets';

async function getS3Client(): Promise<S3Client> {
  const accessKeyId = await getSecret('AWS_ACCESS_KEY_ID');
  const secretAccessKey = await getSecret('AWS_SECRET_ACCESS_KEY');
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || 'https://fly.storage.tigris.dev';
  const region = process.env.AWS_REGION || 'auto';

  return new S3Client({
    endpoint: endpoint,
    region: region,
    credentials: {
      accessKeyId: accessKeyId,
      secretAccessKey: secretAccessKey,
    },
    forcePathStyle: false,
  });
}

/**
 * Proxy endpoint to download the ebook file with proper headers
 * This ensures the file downloads instead of opening in browser
 */
export async function GET(request: NextRequest) {
  try {
    const bucketName = process.env.TIGRIS_BUCKET_NAME || 'company-res';
    const objectKey = 'downloads/Digital_Renovation_V1.pdf';

    console.log('Downloading file via proxy:', { bucketName, objectKey });

    const s3Client = await getS3Client();
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    });

    const response = await s3Client.send(command);
    
    // Get the file stream
    const stream = response.Body as any;
    if (!stream) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    // Convert stream to buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    // Return with proper headers to force download
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Digital_Renovation_V1.pdf"',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'no-cache',
      },
    });
  } catch (error: any) {
    console.error('Error downloading file:', error);
    return NextResponse.json(
      { error: 'Failed to download file', message: error.message },
      { status: 500 }
    );
  }
}


