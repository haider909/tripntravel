// TripnTravel: sends the website's emails from your Gmail.
// Paste this into a new project at script.google.com. See gmail-mail.sql for the steps.

// Run this once. It asks for permission to send email, then prints the SQL to run in Supabase.
function setup() {
  const store = PropertiesService.getScriptProperties();
  let secret = store.getProperty('SECRET');
  if (!secret) {
    secret = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    store.setProperty('SECRET', secret);
  }
  Logger.log('Emails you can still send today: ' + MailApp.getRemainingDailyQuota());
  Logger.log(
    "insert into mail_settings (key, value) values\n" +
      "  ('gmail_url', 'PASTE-WEB-APP-URL'),\n" +
      "  ('gmail_secret', '" + secret + "')\n" +
      "on conflict (key) do update set value = excluded.value;"
  );
}

// The website calls this. Without the secret nothing is sent.
function doPost(e) {
  const answer = (text) => ContentService.createTextOutput(text);
  let mail;
  try {
    mail = JSON.parse(e.postData.contents);
  } catch (err) {
    return answer('bad request');
  }
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!secret || mail.secret !== secret) return answer('not allowed');
  MailApp.sendEmail({ to: mail.to, subject: mail.subject, htmlBody: mail.html, name: 'TripnTravel' });
  return answer('sent');
}
