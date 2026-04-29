import { NextRequest, NextResponse } from 'next/server';
import { checkAvailability } from '@/services/calendarService';
import { addDays, setHours, setMinutes, addMinutes, format } from 'date-fns';
import { google } from 'googleapis';
import { getSecret } from '@/utils/secrets';

async function getCalendarClient() {
  const serviceAccountKey = await getSecret('GOOGLE_SERVICE_ACCOUNT_KEY_JSON');
  const credentials = JSON.parse(serviceAccountKey);
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/calendar', 'https://www.googleapis.com/auth/calendar.events'],
  });
  const authClient = await auth.getClient();
  return google.calendar({ version: 'v3', auth: authClient as any });
}

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || 'availability';
    const dateParam = url.searchParams.get('date');
    
    if (action === 'verify-calendar') {
      // Verify calendar access and ID
      try {
        const calendar = await getCalendarClient();
        const calendarId = await getSecret('GOOGLE_CALENDAR_ID');
        
        console.log(`Verifying access to calendar: ${calendarId}`);
        
        // Try to get calendar metadata
        const calendarInfo = await calendar.calendars.get({
          calendarId: calendarId,
        });
        
        return NextResponse.json({
          success: true,
          calendarId,
          calendarSummary: calendarInfo.data.summary,
          calendarDescription: calendarInfo.data.description,
          timeZone: calendarInfo.data.timeZone,
          accessRole: calendarInfo.data.accessRole,
        });
      } catch (verifyError: any) {
        console.error('Error verifying calendar:', verifyError);
        const errorCode = verifyError.code || verifyError.response?.status;
        const errorMessage = verifyError.message || 'Unknown error';
        
        return NextResponse.json({
          success: false,
          error: 'Failed to verify calendar access',
          message: errorMessage,
          code: errorCode,
          hint: errorCode === 404 
            ? 'Calendar ID might be incorrect. Try using the full email address or "primary" for primary calendar.'
            : errorCode === 403
            ? 'Service account lacks access. Share the calendar with the service account email.'
            : 'Check GOOGLE_CALENDAR_ID and GOOGLE_SERVICE_ACCOUNT_KEY_JSON secrets.',
        }, { status: 500 });
      }
    }
    
    if (action === 'list-events') {
      // List all events in the calendar for debugging
      try {
        const calendar = await getCalendarClient();
        const calendarId = await getSecret('GOOGLE_CALENDAR_ID');
        
        console.log(`Listing events for calendar: ${calendarId}`);
        
        const startDate = dateParam ? new Date(dateParam) : new Date();
        const endDate = new Date(startDate.getTime() + 7 * 24 * 60 * 60 * 1000); // Next 7 days
        
        console.log(`Querying events from ${startDate.toISOString()} to ${endDate.toISOString()}`);
        
        const response = await calendar.events.list({
          calendarId: calendarId,
          timeMin: startDate.toISOString(),
          timeMax: endDate.toISOString(),
          singleEvents: true,
          orderBy: 'startTime',
          maxResults: 50,
        });

        const events = (response.data.items || []).map(event => ({
          id: event.id,
          summary: event.summary,
          start: event.start?.dateTime || event.start?.date,
          end: event.end?.dateTime || event.end?.date,
          status: event.status,
        }));

        return NextResponse.json({
          calendarId,
          timeRange: {
            start: startDate.toISOString(),
            end: endDate.toISOString(),
          },
          totalEvents: events.length,
          events,
        });
      } catch (listError: any) {
        console.error('Error listing calendar events:', listError);
        const errorMessage = listError.message || 'Unknown error';
        const errorCode = listError.code || listError.response?.status;
        const errorDetails = listError.response?.data || {};
        
        return NextResponse.json({
          error: 'Failed to list calendar events',
          message: errorMessage,
          code: errorCode,
          details: errorDetails,
          hint: errorCode === 404 ? 'Calendar ID might be incorrect or service account lacks access. Check GOOGLE_CALENDAR_ID secret.' : undefined,
        }, { status: 500 });
      }
    }
    
    // Default: test availability
    let testDate = dateParam ? new Date(dateParam) : addDays(new Date(), 1);

    console.log(`Testing availability for: ${format(testDate, 'yyyy-MM-dd (EEEE)')}`);

    const results = [];
    
    // Generate 30-minute slots from 6:00 AM to 11:00 PM
    let currentTime = setMinutes(setHours(testDate, 6), 0);
    const endTime = setMinutes(setHours(testDate, 23), 0);

    while (currentTime < endTime) {
      const timeSlot = new Date(currentTime);
      const availability = await checkAvailability(timeSlot, 30);
      
      results.push({
        time: format(timeSlot, 'h:mm a'),
        iso: timeSlot.toISOString(),
        available: availability.isAvailable,
        reason: availability.reason || null
      });

      currentTime = addMinutes(currentTime, 30);
    }

    return NextResponse.json({
      testDate: format(testDate, 'yyyy-MM-dd (EEEE)'),
      totalSlots: results.length,
      availableSlots: results.filter(r => r.available).length,
      unavailableSlots: results.filter(r => !r.available).length,
      slots: results
    });

  } catch (error: any) {
    console.error('Calendar test error:', error);
    return NextResponse.json({ 
      error: 'Failed to test calendar',
      message: error.message,
      stack: error.stack 
    }, { status: 500 });
  }
}