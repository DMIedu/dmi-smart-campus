// Calendar days since the oldest unpaid instalment date, supplied by Fees.
function billingGate(days) {
  if (!Number.isSafeInteger(days) || days < 1) return 'review';
  return days <= 34 ? 'warn' : 'manager';
}
function pilotReceipt(book, branch, amount, request) {
  if (!Object.hasOwn(book, branch) || !request) throw Error('Unknown branch or request');
  const account = book[branch];
  const old = account.receipts.find(row => row.request === request);
  if (old) {
    if (old.amount !== amount) throw Error('Conflicting retry');
    return old;
  }
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > account.balance)
    throw Error('Enter whole rupees within the remaining balance.');
  const receipt = Object.freeze({request, branch, number: account.prefix + '-' +
    String(account.receipts.length+1).padStart(4,'0'), before: account.balance,
    amount, after: account.balance - amount});
  account.receipts.push(receipt);
  account.balance = receipt.after;
  return receipt;
}
