// IMO ship identification numbers are seven digits. The check digit is the last
// digit of 7*d1 + 6*d2 + 5*d3 + 4*d4 + 3*d5 + 2*d6.
function validateImo(value) {
  const raw = String(value ?? "").trim();
  const digits = raw.toUpperCase().replace(/^IMO/, "").replace(/[\s-]+/g, "");
  if (!/^\d{7}$/.test(digits)) {
    return { valid: false, digits, reason: "An IMO number must be seven digits." };
  }
  if (/^(\d)\1{6}$/.test(digits)) {
    return { valid: false, digits, reason: "Repeated digits such as 0000000 are not a real IMO number." };
  }
  const sum = [7, 6, 5, 4, 3, 2].reduce((total, weight, i) => total + weight * Number(digits[i]), 0);
  const check = sum % 10;
  if (check !== Number(digits[6])) {
    return { valid: false, digits, reason: `The check digit should be ${check}, but the number ends in ${digits[6]}.` };
  }
  return { valid: true, digits, reason: "" };
}
export {
  validateImo
};
