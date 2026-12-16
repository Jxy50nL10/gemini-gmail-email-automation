function processInbox() { //PROCESS OUR INBOX
  // Retrieve a batch of email threads that are unread, have the 'Test' label,
  // and do not yet have the 'Processed' label.
  const threads = getUnprocessedEmails();

  // Loop through each retrieved email thread.
  for (const thread of threads) {
    // Use a try-catch block to handle potential errors for a single thread,
    // allowing the script to continue with the next threads if one fails.
    try {
      // Get the first message from the current email thread.
      const message = thread.getMessages()[0];
      // Send the email message to the AI for analysis.
      const analysis = getEmailAnalysis(message);

      // If the analysis returns a result, apply the corresponding Gmail labels.
      if (analysis) {
        applyGmailLabels(thread, analysis);
      }
    } catch (e) {
      // Log an error message to the console if processing a thread fails.
      console.error(`Failed to process thread ${thread.getId()}: ${e.toString()}`);
    }
  }
}

/**
 * Searches Gmail for unprocessed emails and returns them.
 * @returns {GmailApp.GmailThread[]} An array of Gmail threads matching the search criteria.
 */





function getUnprocessedEmails(){
  return GmailApp.search('is:unread -label:Processed', 0, 10) 
}
  
function testReadingEmails() {
  const threads = getUnprocessedEmails()
  for (const thread of threads) {
    console.log(thread.getFirstMessageSubject())
  }
}

function getEmailAnalysis(message) { //NEW FUNCTION AND IT WILL PASS A MESSAGE
  // Retrieve the Gemini API key stored in the script's properties.
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  // Specify the AI model to use. 'flash' is a fast and cost-effective model.
  const model = 'gemini-3.5-flash-lite';
  // Construct the full API endpoint URL.
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  // Define the prompt with detailed instructions for the AI.
  // This prompt tells the AI exactly how to analyze the email and what JSON format to return.
  const prompt = `//GIVING GEMINI SPECIFIC RULES ON WHAT TO LOOK FOR AND WHAT TO IGNORE
    Analyze the following email and determine if it requires a direct response from me. Your output must be a single JSON object with one key:
- "requiresResponse": a boolean (true or false).

Set "requiresResponse" to true ONLY if the email meets one of the following criteria:
1. It is a direct, personal message specifically addressed to me that asks a question.
2. It is a direct request for a specific deliverable or a task that I am personally responsible for.
3. It explicitly needs my review, approval, or a decision from me.
4. It is a message I initiated and is now pending my next response.

Set "requiresResponse" to false in all other cases, including but not limited to:
1. Automated notifications, system-generated emails, or transactional messages (e.g., file access requests, comment threads, purchase receipts).
2. All Google Calendar updates, meeting invitations, and confirmations.
3. Broad announcements, mass newsletters, marketing, promotional emails, or general invitations to events.
4. Informational notes that do not ask for a reply, such as "thank you" messages or "for your information" updates.
5. Emails with a general call to action that is not a direct request to me (e.g., "register now," "sign up here," "view our latest blog post").
6. Messages where I am CC'd for informational purposes and my action is not required.

    Email Subject: "${message.getSubject()}" 
    Email Body:
    ---
    ${message.getPlainBody()} //MESSAGE TEXT
    ---
  `;

  // Log the generated prompt for debugging purposes.
  console.log(prompt);

  // Prepare the data payload in the format required by the Gemini API.
  const payload = { "contents": [{ "parts": [{ "text": prompt }] }] };
  // Configure the HTTP request options.
  const options = {
    'method': 'post',
    'contentType': 'application/json',
    // The payload must be converted to a JSON string.
    'payload': JSON.stringify(payload)
  };

  // Make the API call to the Gemini service.
  const httpResponse = UrlFetchApp.fetch(url, options);
  // Parse the JSON response received from the API.
  const responseData = JSON.parse(httpResponse.getContentText());
  // Extract the text content from the response, clean up any markdown code fences (```), and trim whitespace.
  const jsonString = responseData.candidates[0].content.parts[0].text.replace(/```json|```/g, '').trim();
  // Parse the cleaned text into a final JSON object.
  return JSON.parse(jsonString); //THESE EXTRA LINES JUST CLEAN UP THE EXTRA DATA TO BE ORGANIZED FROM GEMINI INTO A CLEAN USEABLE JAVASCRIPT
}

/**
 * Applies Gmail labels to a thread based on the AI analysis.
 * @param {GmailApp.GmailThread} thread The email thread to label.
 * @param {Object} analysis The analysis object containing the "requiresResponse" boolean.
 */
function applyGmailLabels(thread, analysis) { //THIS WILL BE THREAD MESSAGES BEING ANALYZED BY GEMINI
  const subject = thread.getFirstMessageSubject();
  // Log the AI's decision to the console for monitoring.
  console.log(analysis.requiresResponse);

  // Check if the analysis determined that a response is required.
  if (analysis.requiresResponse) {
    // Get the user-defined label 'To Respond'.
   const toRespondLabel = GmailApp.getUserLabelByName('To Respond');
    // Apply the 'To Respond' label to the thread.
    thread.addLabel(toRespondLabel);
    console.log(`Email "${subject}" labeled as 'To Respond'.`);
  }

  // Always apply the 'Processed' label to prevent the script from analyzing this email again.
  const processedLabel = GmailApp.getUserLabelByName('Processed') || GmailApp.createLabel('Processed');
  thread.addLabel(processedLabel);
  console.log(`Email "${subject}" labeled as 'Processed'.`);
}
