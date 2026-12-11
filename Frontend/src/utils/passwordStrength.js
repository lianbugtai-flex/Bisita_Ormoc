export function getPasswordStrength(password) {
  const characterGroups = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  if (password.length < 8) {
    return {
      label: "Weak",
      message: "Use at least 8 characters.",
      value: 1,
      color: "bg-red-600",
      textColor: "text-red-700",
    };
  }

  if (password.length >= 16 || (password.length >= 8 && characterGroups >= 3)) {
    return {
      label: "Strong",
      message: "Good password. Keep it unique to this account.",
      value: 3,
      color: "bg-green-600",
      textColor: "text-green-700",
    };
  }

  return {
    label: "Fair",
    message: "For more strength, use at least 8 characters and a mix of letters, numbers, and symbols.",
    value: 2,
    color: "bg-yellow-500",
    textColor: "text-yellow-700",
  };
}
