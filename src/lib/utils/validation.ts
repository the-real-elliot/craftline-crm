export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateEmail(email: string): ValidationResult {
  if (!email.trim()) return { valid: false, error: 'Email is required.' };
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) return { valid: false, error: 'Please enter a valid email address.' };
  return { valid: true };
}

export function validatePassword(password: string): ValidationResult {
  if (!password) return { valid: false, error: 'Password is required.' };
  if (password.length < 8) return { valid: false, error: 'Password must be at least 8 characters.' };
  if (!/[A-Z]/.test(password)) return { valid: false, error: 'Password must contain an uppercase letter.' };
  if (!/[a-z]/.test(password)) return { valid: false, error: 'Password must contain a lowercase letter.' };
  if (!/[0-9]/.test(password)) return { valid: false, error: 'Password must contain a number.' };
  return { valid: true };
}

export function validateDisplayName(name: string): ValidationResult {
  if (!name.trim()) return { valid: false, error: 'Name is required.' };
  if (name.trim().length < 2) return { valid: false, error: 'Name must be at least 2 characters.' };
  if (name.trim().length > 50) return { valid: false, error: 'Name must be less than 50 characters.' };
  return { valid: true };
}

export function validateOrganizationName(name: string): ValidationResult {
  if (!name.trim()) return { valid: false, error: 'Organization name is required.' };
  if (name.trim().length < 2) return { valid: false, error: 'Organization name must be at least 2 characters.' };
  if (name.trim().length > 100) return { valid: false, error: 'Organization name must be less than 100 characters.' };
  return { valid: true };
}

export function validateWorkspaceName(name: string): ValidationResult {
  if (!name.trim()) return { valid: false, error: 'Workspace name is required.' };
  if (name.trim().length < 2) return { valid: false, error: 'Workspace name must be at least 2 characters.' };
  if (name.trim().length > 50) return { valid: false, error: 'Workspace name must be less than 50 characters.' };
  return { valid: true };
}

export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
