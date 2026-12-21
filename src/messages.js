export const ERRORS = {
  closed: 'Entries and voting are closed. The deadline was January 30, 2027 at 11:59 PM ET.',
  name: 'Enter your full name, first and last.',
  email: 'Enter a valid email address.',
  phone: 'Enter a valid US phone number.',
  neighborhood: 'Enter your Jacksonville or St. Johns neighborhood or ZIP code.',
  note: 'Keep the note to 400 characters or fewer.',
  photo_missing: 'Add 1 to 4 photos of your fence.',
  photo_too_many: 'You can add up to 4 photos per entry.',
  photo_type: 'Upload a JPG, PNG, WEBP, or GIF photo.',
  photo_small: 'That photo is too small. Use a clear picture at least 320 pixels on the long side.',
  photo_large: 'Each photo must be 8 MB or smaller. Choose a smaller one.',
  photo_invalid: 'We could not read that photo. Upload a JPG or PNG. On iPhone, use Most Compatible or export the photo as a JPG.',
  rules: 'Check the box to agree to the giveaway rules.',
  follow: 'Confirm that you follow @topfence.llc on Instagram or Top Fence on Facebook to enter.',
  vote_follow: 'Confirm that you follow @topfence.llc on Instagram or Top Fence on Facebook to vote.',
  rate: 'Too many tries from this network. Please wait a bit and try again.',
  origin: 'That submission was rejected.',
  duplicate: 'That email or phone number has already voted. One vote per person.',
  missing: 'That fence is no longer in the giveaway.',
  bad_password: 'That password is not correct.',
  locked_out: 'Too many sign-in attempts. Try again in a few minutes.',
  csrf: 'Your admin session expired. Sign in again.',
  server: 'Something went wrong. Please try again.',
  honeypot: 'Something went wrong. Please try again.',
};

export const NOTICES = {
  removed: 'Entry removed.',
  hidden: 'Entry hidden from the public gallery.',
  restored: 'Entry is live on the public gallery again.',
};

export function errorMessage(code) {
  return ERRORS[code] || ERRORS.server;
}
