'use server';
/**
 * @fileOverview Tigris storage service for generating presigned URLs.
 * Uses AWS SDK v3 S3-compatible client to interact with Tigris buckets.
 */

import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getSecret } from '@/utils/secrets';

// Initialize S3 client for Tigris
const getS3Client = async (): Promise<S3Client> => {
  const accessKeyId = await getSecret('AWS_ACCESS_KEY_ID');
  const secretAccessKey = await getSecret('AWS_SECRET_ACCESS_KEY');
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || 'https://fly.storage.tigris.dev';
  const region = process.env.AWS_REGION || 'auto';

  console.log('Initializing Tigris S3 client:', {
    endpoint,
    region,
    hasAccessKey: !!accessKeyId,
    hasSecretKey: !!secretAccessKey,
  });

  return new S3Client({
    endpoint: endpoint,
    region: region,
    credentials: {
      accessKeyId: accessKeyId,
      secretAccessKey: secretAccessKey,
    },
    forcePathStyle: false, // Tigris uses virtual-hosted-style addressing
  });
};

/**
 * Generates a presigned URL for downloading the ebook from Tigris bucket.
 * @param expiresIn - URL expiration time in seconds (default: 7 days)
 * @returns Presigned URL string
 */
export async function getEbookDownloadUrl(expiresIn: number = 604800): Promise<string> {
  try {
    const bucketName = process.env.TIGRIS_BUCKET_NAME || 'company-res';
    const objectKey = 'downloads/Digital_Renovation_V1.pdf';

    console.log('Generating presigned URL:', { bucketName, objectKey, expiresIn });

    const s3Client = await getS3Client();
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      ResponseContentDisposition: `attachment; filename="Digital_Renovation_V1.pdf"`,
      ResponseContentType: 'application/pdf',
    });

    const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn });
    
    // Verify the URL was generated correctly
    if (!presignedUrl || !presignedUrl.startsWith('http')) {
      throw new Error('Invalid presigned URL generated');
    }
    
    // Log partial URL for debugging (first 80 chars)
    console.log('Presigned URL generated successfully:', presignedUrl.substring(0, 80) + '...');
    
    return presignedUrl;
  } catch (error: any) {
    console.error('Error generating presigned URL for ebook:', error);
    console.error('Error details:', {
      message: error.message,
      name: error.name,
      stack: error.stack?.substring(0, 200),
    });
    throw new Error(`Failed to generate download URL: ${error.message || 'Unknown error'}`);
  }
}

