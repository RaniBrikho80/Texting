export function formatPhoneNumber(phone: string): string {
  // Handle null, undefined, or empty values with nullish coalescing
  const phoneStr = String(phone ?? '');
  if (!phoneStr || phoneStr === 'null' || phoneStr === 'undefined') return 'N/A';
  
  // Remove all non-digits
  let cleaned = phoneStr.replace(/\D/g, '');
  
  // Handle 11-digit numbers starting with 1 (remove the leading 1)
  if (cleaned.length === 11 && cleaned.startsWith('1')) {
    cleaned = cleaned.substring(1);
  }
  
  if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
  }
  
  // Return original if not 10 digits after cleaning
  return phoneStr || 'Invalid Number';
}

export function formatDuration(seconds: number): string {
  if (!seconds) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}