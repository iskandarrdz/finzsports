/**
 * Fills in the "FINZ Sports - User Acceptance Test (UAT)" Google Form.
 * How to use: choose "buildUatForm" at the top, click Run, and allow access.
 * Running it again rebuilds the form, but never once people have answered.
 */
const FORM_ID = '1nSzpDwHye_hcq9ea7K6ccJ-dEtps_Tuwbu36ofCyBas';
const SITE = 'https://finzsports.my';
const RESULTS = ['Pass', 'Fail', 'Not tested'];
const AGREE = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];

function buildUatForm() {
  const form = FormApp.openById(FORM_ID);
  if (form.getResponses().length > 0) {
    throw new Error('This form already has responses, so it was left unchanged.');
  }
  form.getItems().forEach(function () { form.deleteItem(0); });

  form.setTitle('FINZ Sports - User Acceptance Test (UAT)')
    .setDescription(
      'Thank you for helping to test FINZ Sports, the online court booking and social match system for Pura Kencana @ FINZ Sports Center. ' +
      'This test is part of a Final Year Project at Universiti Tun Hussein Onn Malaysia (UTHM).\n\n' +
      'HOW IT WORKS\n' +
      '1. Open ' + SITE + ' in another tab or on another device.\n' +
      '2. Follow the steps under each question and compare what happens with the expected result.\n' +
      '3. Choose Pass if it matches, Fail if it does not, or Not tested if you could not try it.\n\n' +
      'You are testing the system, not yourself. A "Fail" is useful to us, so please answer honestly.')
    .setProgressBar(true)
    .setCollectEmail(false)
    .setAllowResponseEdits(false)
    .setShowLinkToRespondAgain(false)
    .setConfirmationMessage('Thank you! Your answers have been recorded and will be used to improve FINZ Sports.');

  // ---------- Page 1: tester ----------
  form.addCheckboxItem()
    .setTitle('Consent')
    .setHelpText('Your answers are used only for this project and are reported as a group. Taking part is voluntary.')
    .setChoiceValues(['I agree to take part in this test'])
    .setRequired(true);
  form.addTextItem().setTitle('Name (optional)');
  choice(form, 'Age group', ['Below 18', '18 - 24', '25 - 34', '35 - 44', '45 and above']);
  choice(form, 'Which best describes you?', ['Student', 'Pura Kencana resident', 'Member of the public', 'FINZ Sports staff'], true);
  choice(form, 'How often do you play sports at a court?', ['Every week', 'A few times a month', 'Once a month or less', 'Never']);
  choice(form, 'How do you usually book a court?', ['WhatsApp or phone call', 'Walk in to the counter', 'Online booking website or app', 'I do not book courts'], true);
  choice(form, 'Which device are you using for this test?', ['Android phone', 'iPhone', 'Laptop or desktop computer', 'Tablet'], true);
  choice(form, 'Which browser are you using?', ['Google Chrome', 'Microsoft Edge', 'Safari'], true);
  const role = form.addMultipleChoiceItem()
    .setTitle('Which part will you test?')
    .setHelpText('Choose Staff only if you were given a staff (admin) account.')
    .setRequired(true);

  // ---------- Member pages ----------
  const memberPage = page(form, 'Module 1: Registration and Login',
    'Please use an email address you can open now.');
  test(form, 'M1-1', 'Register a new account',
    'On the login page choose "Register now", fill in your details and select "Register".',
    'Your account is created and a verification email is sent to you.');
  test(form, 'M1-2', 'Register again with the same email',
    'Log out, then try to register another account with the same email address.',
    'An error message appears and no second account is created.');
  test(form, 'M1-3', 'Verify your email address',
    'BEFORE opening the link, log in and do test M2-5 at the top of the next page. Then open the verification email and select the link.',
    'The system confirms that your email address is verified.');
  test(form, 'M1-4', 'Log in with your email and password',
    'Log out, then sign in with the correct email and password.',
    'You are logged in and see the member dashboard.');
  test(form, 'M1-5', 'Log in with a wrong password',
    'Log out and try to sign in with a wrong password. Then try it more than 10 times within one minute.',
    'The login is rejected with an error message, and repeated attempts are blocked for a short time. Wait one minute before you continue.');
  test(form, 'M1-6', 'Sign in with Google',
    'On the login page select "Continue with Google" and choose your Google account.',
    'You are logged in through Google.');
  problem(form);

  page(form, 'Module 2: Court Booking', 'Open "Book a Court" from the menu.');
  test(form, 'M2-5', 'Book before verifying your email',
    'Using an account that is NOT verified yet, try to book a court.',
    'The booking is blocked and you are asked to verify your email address.');
  test(form, 'M2-1', 'See live court availability',
    'Choose a sport, date, start time and duration, then select "Check Availability".',
    'Every court is shown as available, booked or under maintenance.');
  test(form, 'M2-2', 'Automatic price calculation',
    'Select a court, then change the duration or select a second court.',
    'The total price is shown and changes to match your selection.');
  test(form, 'M2-3', 'Book an available court',
    'Select an available court, continue, review the details and go to the payment.',
    'The booking is held for you while you are taken to the payment.');
  test(form, 'M2-4', 'Double booking is prevented',
    'After you have paid for a court in Module 3, try to book the same court, date and time again. You can also ask a friend to try.',
    'The second booking is not allowed.');
  problem(form);

  page(form, 'Module 3: Payment',
    'This is a test payment. Continue only if the card payment page shows a "Sandbox" or "Test" label, and NEVER enter a real card.\n\n' +
    'Test card number: 4242 4242 4242 4242\nExpiry date: any future date, for example 12/30\nSecurity code: any 3 digits, for example 123');
  test(form, 'M3-2', 'Leave without paying',
    'Start a card payment, then go back from the payment page without paying. Check "My Bookings" and your points.',
    'The booking is not confirmed and no reward points are given.');
  test(form, 'M3-1', 'Pay for a booking by card',
    'Book a court worth at least RM 30 in total, choose "Card" and pay with the test card above.',
    'The payment succeeds and the booking shows as Confirmed in "My Bookings".');
  test(form, 'M3-3', 'Pay with Online Banking (FPX)',
    'Make another booking and choose "Online Banking (FPX)". On the Stripe page, enter your email, select any bank and press Continue. On the test bank page, press "Authorize Test Payment". No real money is used.',
    'The success page shows the payment method, bank and amount, and the booking shows as Confirmed in "My Bookings".');
  problem(form);

  page(form, 'Module 4: Social Game Matching',
    'Open "Match Lobby" from the menu. For M4-3 and M4-4 you need a match hosted by another tester.');
  test(form, 'M4-1', 'Host a social match',
    'Select "Host a Match", fill in the match details, choose a court and pay with the test card.',
    'The match is created and appears in the Match Lobby.');
  test(form, 'M4-2', 'Browse the Match Lobby',
    'Look at the list of open matches.',
    'Open matches are shown in blue with the number of players or slots left.');
  test(form, 'M4-3', 'Join a match',
    'Open a match hosted by another tester that still has a free slot, then select "Join Match".',
    'You are added to the match and the number of free slots goes down.');
  test(form, 'M4-4', 'Leave a match',
    'Open the match you joined and select "Leave Match".',
    'You are removed and your slot is free again.');
  test(form, 'M4-5', 'Cancel a match you host',
    'Open the match you created and select "Cancel Match".',
    'You are asked to confirm twice, then the match is cancelled.');
  problem(form);

  page(form, 'Module 5: Reward and Loyalty', 'Open "Rewards" from the menu. You need at least 30 points for M5-2.');
  test(form, 'M5-1', 'Earn points from a paid booking',
    'After your card payment, check your available points.',
    'Points are added: 1 point for every RM 1 paid.');
  test(form, 'M5-2', 'Claim a reward',
    'Choose a reward you have enough points for and select "Claim".',
    'You are asked to confirm, your points are deducted and a voucher code is created.');
  test(form, 'M6-1', 'Staff pages are closed to members',
    'While logged in as a member, open ' + SITE + '/admin/dashboard',
    'You cannot see the staff portal.');
  problem(form);

  page(form, 'Other features', 'A few more things to try. Choose Not tested if you run out of time.');
  test(form, 'A-1', 'Receipt',
    'In "My Bookings", download the PDF receipt of a paid booking. Check your email as well.',
    'The receipt opens with the correct booking details, and a copy is in your email.');
  test(form, 'A-2', 'Update your profile',
    'In "My Profile", edit your details and save.',
    'The new details are saved and shown.');
  test(form, 'A-3', 'Change the language',
    'At the top right, press EN or BM to switch between English and Bahasa Melayu.',
    'The pages change to the language you chose.');
  test(form, 'A-4', 'Day mode and Night mode',
    'At the top right, press the sun or moon button to switch between Day mode and Night mode.',
    'The colours change and all text is still easy to read.');
  test(form, 'A-5', 'AI assistant',
    'Open "Assistant" and ask, by typing or by voice: "Is there a badminton court free tomorrow at 8pm?"',
    'The assistant gives a clear answer about availability.');
  test(form, 'A-6', 'Reset a forgotten password',
    'Log out, select "Forgot your password?", enter your email, then open the link in the email and set a new password.',
    'The email arrives, and you can sign in with the new password.');
  problem(form);

  // ---------- Staff page ----------
  const staffPage = page(form, 'Staff tests: Admin Portal and Voucher Counter',
    'Sign in with your staff account. Use test bookings and test courts only, because changes here affect the live system.');
  test(form, 'M6-2', 'Overview dashboard',
    'Open "Overview".', 'The statistics and charts are displayed.');
  test(form, 'M6-3', 'Change the role of a user',
    'In "Members", change the role of a test account, then change it back.', 'The role is updated.');
  test(form, 'M6-4', 'Add, edit and close a court',
    'In "Facilities", add a test court, edit its details, then set it to Maintenance.', 'Each change is saved and shown.');
  test(form, 'M6-5', 'Delete a court',
    'Try to delete a court that has upcoming bookings. Then delete a test court that has only past bookings.',
    'The first deletion is blocked. The second court is archived and can be restored.');
  test(form, 'M6-6', 'Update a price',
    'In "Pricing", change one rate, check the price of a new booking, then change the rate back.',
    'The new booking uses the new price.');
  test(form, 'M6-7', 'Create a walk-in booking',
    'In "Schedule", select an empty slot and book it for a registered member.', 'The booking is created and appears in the schedule.');
  test(form, 'M6-8', 'Cancel a booking with a refund',
    'Cancel a paid test booking, enter a reason and choose to refund it.', 'The booking is cancelled and marked as refunded.');
  test(form, 'M5-4', 'Points are taken back after a refund',
    'Check the points of the member whose booking you refunded in M6-8.', 'The points earned from that booking are deducted.');
  test(form, 'M6-9', 'Check in a customer',
    'Try to check in a booking that starts more than 1 hour from now, then one that starts within 1 hour.',
    'The early check-in is not allowed. The second check-in is recorded.');
  test(form, 'M5-3', 'Redeem a voucher',
    'In "Voucher Counter", enter the voucher code of a member and mark it as collected.',
    'The voucher is found and, after you confirm, marked as collected.');
  problem(form);

  // ---------- Evaluation (everyone) ----------
  const evaluationPage = page(form, 'Your opinion of FINZ Sports', 'Choose how much you agree with each statement.');
  agreement(form, 'Usefulness', [
    'The system has the functions I need',
    'Booking here is faster than booking through WhatsApp',
    'The system helps to avoid double bookings',
    'The social match feature makes it easier to find players',
    'Having my booking records and receipts in one place is useful']);
  agreement(form, 'Ease of use', [
    'The system is easy to learn',
    'The menus and buttons are clear',
    'I could complete my tasks without help',
    'The messages told me clearly what to do',
    'The system works well on my device']);
  agreement(form, 'Design, speed and trust', [
    'The design is attractive',
    'The text is easy to read',
    'The pages load quickly',
    'I feel safe using the system to pay and store my details']);
  form.addScaleItem().setTitle('Overall, how satisfied are you with FINZ Sports?')
    .setBounds(1, 5).setLabels('Very dissatisfied', 'Very satisfied').setRequired(true);
  choice(form, 'Would you use FINZ Sports for your next booking?', ['Yes', 'Maybe', 'No']);
  choice(form, 'Do you accept the system as ready to use?', ['Yes, as it is', 'Yes, after small fixes', 'No, it needs major changes']);
  form.addParagraphTextItem().setTitle('What did you like most?');
  form.addParagraphTextItem().setTitle('What should be improved or added?');

  // ---------- Routing: members skip the staff page ----------
  role.setChoices([
    role.createChoice('Member (book, pay, join matches, claim rewards)', memberPage),
    role.createChoice('Staff (admin portal and voucher counter)', staffPage)]);
  staffPage.setGoToPage(evaluationPage);

  try { form.setPublished(true); } catch (e) { Logger.log('Please select Publish in the form yourself. ' + e.message); }
  try { form.setAcceptingResponses(true); } catch (e) { Logger.log(e.message); }
  Logger.log('DONE. Share this link with your testers: ' + form.getPublishedUrl());
}

function page(form, title, help) {
  return form.addPageBreakItem().setTitle(title).setHelpText(help);
}

function test(form, id, title, steps, expected) {
  form.addMultipleChoiceItem()
    .setTitle(id + '  ' + title)
    .setHelpText('Steps: ' + steps + '\n\nExpected result: ' + expected)
    .setChoiceValues(RESULTS)
    .setRequired(true);
}

function problem(form) {
  form.addParagraphTextItem()
    .setTitle('If anything on this page failed, what happened?')
    .setHelpText('Please include the test number, for example M1-2.');
}

function choice(form, title, options, other) {
  const item = form.addMultipleChoiceItem().setTitle(title).setChoiceValues(options).setRequired(true);
  if (other) item.showOtherOption(true);
}

function agreement(form, title, statements) {
  form.addGridItem().setTitle(title).setRows(statements).setColumns(AGREE).setRequired(true);
}
