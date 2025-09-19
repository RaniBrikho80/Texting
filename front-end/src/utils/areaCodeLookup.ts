// Area code to location mapping for enhanced caller information display
interface AreaCodeInfo {
  city: string;
  state: string;
  region?: string;
}

// Common US area codes with their primary locations
const areaCodeMap: Record<string, AreaCodeInfo> = {
  // Major metropolitan areas
  '212': { city: 'New York', state: 'NY', region: 'Manhattan' },
  '213': { city: 'Los Angeles', state: 'CA', region: 'Downtown' },
  '214': { city: 'Dallas', state: 'TX' },
  '215': { city: 'Philadelphia', state: 'PA' },
  '216': { city: 'Cleveland', state: 'OH' },
  '217': { city: 'Springfield', state: 'IL' },
  '218': { city: 'Duluth', state: 'MN' },
  '219': { city: 'Gary', state: 'IN' },
  '224': { city: 'Evanston', state: 'IL' },
  '225': { city: 'Baton Rouge', state: 'LA' },
  '228': { city: 'Gulfport', state: 'MS' },
  '229': { city: 'Albany', state: 'GA' },
  '231': { city: 'Muskegon', state: 'MI' },
  '234': { city: 'Akron', state: 'OH' },
  '239': { city: 'Fort Myers', state: 'FL' },
  '240': { city: 'Rockville', state: 'MD' },
  '248': { city: 'Troy', state: 'MI', region: 'Detroit Metro' },
  '251': { city: 'Mobile', state: 'AL' },
  '252': { city: 'Greenville', state: 'NC' },
  '253': { city: 'Tacoma', state: 'WA' },
  '254': { city: 'Killeen', state: 'TX' },
  '256': { city: 'Huntsville', state: 'AL' },
  '260': { city: 'Fort Wayne', state: 'IN' },
  '262': { city: 'Kenosha', state: 'WI' },
  '267': { city: 'Philadelphia', state: 'PA' },
  '269': { city: 'Kalamazoo', state: 'MI' },
  '270': { city: 'Bowling Green', state: 'KY' },
  '272': { city: 'Scranton', state: 'PA' },
  '276': { city: 'Bristol', state: 'VA' },
  '281': { city: 'Houston', state: 'TX', region: 'Suburbs' },
  '301': { city: 'Rockville', state: 'MD' },
  '302': { city: 'Wilmington', state: 'DE' },
  '303': { city: 'Denver', state: 'CO' },
  '304': { city: 'Charleston', state: 'WV' },
  '305': { city: 'Miami', state: 'FL' },
  '307': { city: 'Cheyenne', state: 'WY' },
  '308': { city: 'North Platte', state: 'NE' },
  '309': { city: 'Peoria', state: 'IL' },
  '310': { city: 'Beverly Hills', state: 'CA', region: 'West LA' },
  '312': { city: 'Chicago', state: 'IL', region: 'Downtown' },
  '313': { city: 'Detroit', state: 'MI' },
  '314': { city: 'St. Louis', state: 'MO' },
  '315': { city: 'Syracuse', state: 'NY' },
  '316': { city: 'Wichita', state: 'KS' },
  '317': { city: 'Indianapolis', state: 'IN' },
  '318': { city: 'Shreveport', state: 'LA' },
  '319': { city: 'Cedar Rapids', state: 'IA' },
  '320': { city: 'St. Cloud', state: 'MN' },
  '321': { city: 'Orlando', state: 'FL', region: 'East' },
  '323': { city: 'Los Angeles', state: 'CA', region: 'Central' },
  '325': { city: 'Abilene', state: 'TX' },
  '330': { city: 'Akron', state: 'OH' },
  '331': { city: 'Aurora', state: 'IL' },
  '334': { city: 'Montgomery', state: 'AL' },
  '336': { city: 'Greensboro', state: 'NC' },
  '337': { city: 'Lafayette', state: 'LA' },
  '339': { city: 'Boston', state: 'MA', region: 'Metro' },
  '347': { city: 'Brooklyn', state: 'NY' },
  '351': { city: 'Lowell', state: 'MA' },
  '352': { city: 'Gainesville', state: 'FL' },
  '360': { city: 'Olympia', state: 'WA' },
  '361': { city: 'Corpus Christi', state: 'TX' },
  '364': { city: 'Bowling Green', state: 'KY' },
  '380': { city: 'Columbus', state: 'OH' },
  '385': { city: 'Salt Lake City', state: 'UT' },
  '386': { city: 'Daytona Beach', state: 'FL' },
  '401': { city: 'Providence', state: 'RI' },
  '402': { city: 'Omaha', state: 'NE' },
  '404': { city: 'Atlanta', state: 'GA' },
  '405': { city: 'Oklahoma City', state: 'OK' },
  '406': { city: 'Billings', state: 'MT' },
  '407': { city: 'Orlando', state: 'FL' },
  '408': { city: 'San Jose', state: 'CA' },
  '409': { city: 'Beaumont', state: 'TX' },
  '410': { city: 'Baltimore', state: 'MD' },
  '412': { city: 'Pittsburgh', state: 'PA' },
  '413': { city: 'Springfield', state: 'MA' },
  '414': { city: 'Milwaukee', state: 'WI' },
  '415': { city: 'San Francisco', state: 'CA' },
  '417': { city: 'Springfield', state: 'MO' },
  '419': { city: 'Toledo', state: 'OH' },
  '423': { city: 'Chattanooga', state: 'TN' },
  '424': { city: 'Beverly Hills', state: 'CA', region: 'West LA' },
  '425': { city: 'Bellevue', state: 'WA' },
  '430': { city: 'Dallas', state: 'TX', region: 'Northeast' },
  '432': { city: 'Midland', state: 'TX' },
  '434': { city: 'Lynchburg', state: 'VA' },
  '435': { city: 'St. George', state: 'UT' },
  '440': { city: 'Cleveland', state: 'OH', region: 'Suburbs' },
  '442': { city: 'Oceanside', state: 'CA' },
  '443': { city: 'Baltimore', state: 'MD' },
  '445': { city: 'Philadelphia', state: 'PA' },
  '447': { city: 'Springfield', state: 'IL' },
  '458': { city: 'Eugene', state: 'OR' },
  '463': { city: 'Indianapolis', state: 'IN' },
  '464': { city: 'Evanston', state: 'IL' },
  '469': { city: 'Dallas', state: 'TX', region: 'Suburbs' },
  '470': { city: 'Atlanta', state: 'GA', region: 'Metro' },
  '475': { city: 'Bridgeport', state: 'CT' },
  '478': { city: 'Macon', state: 'GA' },
  '479': { city: 'Fort Smith', state: 'AR' },
  '480': { city: 'Scottsdale', state: 'AZ' },
  '484': { city: 'Allentown', state: 'PA' },
  '501': { city: 'Little Rock', state: 'AR' },
  '502': { city: 'Louisville', state: 'KY' },
  '503': { city: 'Portland', state: 'OR' },
  '504': { city: 'New Orleans', state: 'LA' },
  '505': { city: 'Albuquerque', state: 'NM' },
  '507': { city: 'Rochester', state: 'MN' },
  '508': { city: 'Worcester', state: 'MA' },
  '509': { city: 'Spokane', state: 'WA' },
  '510': { city: 'Oakland', state: 'CA' },
  '512': { city: 'Austin', state: 'TX' },
  '513': { city: 'Cincinnati', state: 'OH' },
  '515': { city: 'Des Moines', state: 'IA' },
  '516': { city: 'Hempstead', state: 'NY', region: 'Long Island' },
  '517': { city: 'Lansing', state: 'MI' },
  '518': { city: 'Albany', state: 'NY' },
  '520': { city: 'Tucson', state: 'AZ' },
  '530': { city: 'Redding', state: 'CA' },
  '531': { city: 'Omaha', state: 'NE' },
  '534': { city: 'Eau Claire', state: 'WI' },
  '539': { city: 'Tulsa', state: 'OK' },
  '540': { city: 'Roanoke', state: 'VA' },
  '541': { city: 'Eugene', state: 'OR' },
  '551': { city: 'Hackensack', state: 'NJ' },
  '559': { city: 'Fresno', state: 'CA' },
  '561': { city: 'West Palm Beach', state: 'FL' },
  '562': { city: 'Long Beach', state: 'CA' },
  '563': { city: 'Davenport', state: 'IA' },
  '564': { city: 'Everett', state: 'WA' },
  '567': { city: 'Toledo', state: 'OH' },
  '570': { city: 'Scranton', state: 'PA' },
  '571': { city: 'Arlington', state: 'VA' },
  '573': { city: 'Columbia', state: 'MO' },
  '574': { city: 'South Bend', state: 'IN' },
  '575': { city: 'Las Cruces', state: 'NM' },
  '580': { city: 'Lawton', state: 'OK' },
  '585': { city: 'Rochester', state: 'NY' },
  '586': { city: 'Warren', state: 'MI' },
  '601': { city: 'Jackson', state: 'MS' },
  '602': { city: 'Phoenix', state: 'AZ' },
  '603': { city: 'Manchester', state: 'NH' },
  '605': { city: 'Sioux Falls', state: 'SD' },
  '606': { city: 'Ashland', state: 'KY' },
  '607': { city: 'Binghamton', state: 'NY' },
  '608': { city: 'Madison', state: 'WI' },
  '609': { city: 'Trenton', state: 'NJ' },
  '610': { city: 'Allentown', state: 'PA' },
  '612': { city: 'Minneapolis', state: 'MN' },
  '614': { city: 'Columbus', state: 'OH' },
  '615': { city: 'Nashville', state: 'TN' },
  '616': { city: 'Grand Rapids', state: 'MI' },
  '617': { city: 'Boston', state: 'MA' },
  '618': { city: 'Carbondale', state: 'IL' },
  '619': { city: 'San Diego', state: 'CA' },
  '620': { city: 'Garden City', state: 'KS' },
  '623': { city: 'Phoenix', state: 'AZ', region: 'West Valley' },
  '626': { city: 'Pasadena', state: 'CA' },
  '628': { city: 'San Francisco', state: 'CA' },
  '629': { city: 'Nashville', state: 'TN' },
  '630': { city: 'Aurora', state: 'IL' },
  '631': { city: 'Huntington', state: 'NY', region: 'Long Island' },
  '636': { city: 'O\'Fallon', state: 'MO' },
  '641': { city: 'Mason City', state: 'IA' },
  '646': { city: 'New York', state: 'NY', region: 'Manhattan' },
  '647': { city: 'Toronto', state: 'ON', region: 'Canada' },
  '650': { city: 'Palo Alto', state: 'CA', region: 'Silicon Valley' },
  '651': { city: 'St. Paul', state: 'MN' },
  '657': { city: 'Anaheim', state: 'CA' },
  '660': { city: 'Sedalia', state: 'MO' },
  '661': { city: 'Bakersfield', state: 'CA' },
  '662': { city: 'Tupelo', state: 'MS' },
  '667': { city: 'Baltimore', state: 'MD' },
  '669': { city: 'San Jose', state: 'CA' },
  '678': { city: 'Atlanta', state: 'GA', region: 'Suburbs' },
  '679': { city: 'Detroit', state: 'MI' },
  '681': { city: 'Charleston', state: 'WV' },
  '682': { city: 'Fort Worth', state: 'TX' },
  '689': { city: 'Orlando', state: 'FL' },
  '701': { city: 'Fargo', state: 'ND' },
  '702': { city: 'Las Vegas', state: 'NV' },
  '703': { city: 'Arlington', state: 'VA' },
  '704': { city: 'Charlotte', state: 'NC' },
  '706': { city: 'Augusta', state: 'GA' },
  '707': { city: 'Santa Rosa', state: 'CA' },
  '708': { city: 'Chicago Heights', state: 'IL', region: 'Suburbs' },
  '712': { city: 'Sioux City', state: 'IA' },
  '713': { city: 'Houston', state: 'TX' },
  '714': { city: 'Anaheim', state: 'CA' },
  '715': { city: 'Eau Claire', state: 'WI' },
  '716': { city: 'Buffalo', state: 'NY' },
  '717': { city: 'Lancaster', state: 'PA' },
  '718': { city: 'Brooklyn', state: 'NY' },
  '719': { city: 'Colorado Springs', state: 'CO' },
  '720': { city: 'Denver', state: 'CO' },
  '724': { city: 'Pittsburgh', state: 'PA', region: 'Suburbs' },
  '725': { city: 'Las Vegas', state: 'NV' },
  '727': { city: 'St. Petersburg', state: 'FL' },
  '731': { city: 'Jackson', state: 'TN' },
  '732': { city: 'New Brunswick', state: 'NJ' },
  '734': { city: 'Ann Arbor', state: 'MI' },
  '737': { city: 'Austin', state: 'TX' },
  '740': { city: 'Zanesville', state: 'OH' },
  '743': { city: 'Greensboro', state: 'NC' },
  '747': { city: 'Burbank', state: 'CA' },
  '754': { city: 'Fort Lauderdale', state: 'FL' },
  '757': { city: 'Virginia Beach', state: 'VA' },
  '760': { city: 'Oceanside', state: 'CA' },
  '762': { city: 'Augusta', state: 'GA' },
  '763': { city: 'Minneapolis', state: 'MN', region: 'Suburbs' },
  '765': { city: 'Muncie', state: 'IN' },
  '769': { city: 'Jackson', state: 'MS' },
  '770': { city: 'Atlanta', state: 'GA', region: 'Suburbs' },
  '772': { city: 'Port St. Lucie', state: 'FL' },
  '773': { city: 'Chicago', state: 'IL' },
  '774': { city: 'Worcester', state: 'MA' },
  '775': { city: 'Reno', state: 'NV' },
  '779': { city: 'Rockford', state: 'IL' },
  '781': { city: 'Boston', state: 'MA', region: 'Suburbs' },
  '785': { city: 'Topeka', state: 'KS' },
  '786': { city: 'Miami', state: 'FL' },
  '787': { city: 'San Juan', state: 'PR' },
  '801': { city: 'Salt Lake City', state: 'UT' },
  '802': { city: 'Burlington', state: 'VT' },
  '803': { city: 'Columbia', state: 'SC' },
  '804': { city: 'Richmond', state: 'VA' },
  '805': { city: 'Santa Barbara', state: 'CA' },
  '806': { city: 'Lubbock', state: 'TX' },
  '808': { city: 'Honolulu', state: 'HI' },
  '810': { city: 'Flint', state: 'MI' },
  '812': { city: 'Evansville', state: 'IN' },
  '813': { city: 'Tampa', state: 'FL' },
  '814': { city: 'Erie', state: 'PA' },
  '815': { city: 'Rockford', state: 'IL' },
  '816': { city: 'Kansas City', state: 'MO' },
  '817': { city: 'Fort Worth', state: 'TX' },
  '818': { city: 'Burbank', state: 'CA', region: 'San Fernando Valley' },
  '828': { city: 'Asheville', state: 'NC' },
  '830': { city: 'New Braunfels', state: 'TX' },
  '831': { city: 'Salinas', state: 'CA' },
  '832': { city: 'Houston', state: 'TX' },
  '843': { city: 'Charleston', state: 'SC' },
  '845': { city: 'Poughkeepsie', state: 'NY' },
  '847': { city: 'Evanston', state: 'IL' },
  '848': { city: 'New Brunswick', state: 'NJ' },
  '850': { city: 'Tallahassee', state: 'FL' },
  '856': { city: 'Camden', state: 'NJ' },
  '857': { city: 'Boston', state: 'MA' },
  '858': { city: 'San Diego', state: 'CA', region: 'North County' },
  '859': { city: 'Lexington', state: 'KY' },
  '860': { city: 'Hartford', state: 'CT' },
  '862': { city: 'Newark', state: 'NJ' },
  '863': { city: 'Lakeland', state: 'FL' },
  '864': { city: 'Greenville', state: 'SC' },
  '865': { city: 'Knoxville', state: 'TN' },
  '870': { city: 'Jonesboro', state: 'AR' },
  '872': { city: 'Chicago', state: 'IL' },
  '878': { city: 'Pittsburgh', state: 'PA' },
  '901': { city: 'Memphis', state: 'TN' },
  '903': { city: 'Tyler', state: 'TX' },
  '904': { city: 'Jacksonville', state: 'FL' },
  '906': { city: 'Marquette', state: 'MI' },
  '907': { city: 'Anchorage', state: 'AK' },
  '908': { city: 'Elizabeth', state: 'NJ' },
  '909': { city: 'San Bernardino', state: 'CA' },
  '910': { city: 'Wilmington', state: 'NC' },
  '912': { city: 'Savannah', state: 'GA' },
  '913': { city: 'Overland Park', state: 'KS' },
  '914': { city: 'Yonkers', state: 'NY' },
  '915': { city: 'El Paso', state: 'TX' },
  '916': { city: 'Sacramento', state: 'CA' },
  '917': { city: 'New York', state: 'NY', region: 'Mobile' },
  '918': { city: 'Tulsa', state: 'OK' },
  '919': { city: 'Raleigh', state: 'NC' },
  '920': { city: 'Green Bay', state: 'WI' },
  '925': { city: 'Concord', state: 'CA' },
  '928': { city: 'Flagstaff', state: 'AZ' },
  '929': { city: 'Queens', state: 'NY' },
  '930': { city: 'Texarkana', state: 'TX' },
  '931': { city: 'Clarksville', state: 'TN' },
  '934': { city: 'Hempstead', state: 'NY' },
  '936': { city: 'Huntsville', state: 'TX' },
  '937': { city: 'Dayton', state: 'OH' },
  '938': { city: 'Huntsville', state: 'AL' },
  '940': { city: 'Wichita Falls', state: 'TX' },
  '941': { city: 'Sarasota', state: 'FL' },
  '947': { city: 'Troy', state: 'MI' },
  '949': { city: 'Irvine', state: 'CA' },
  '951': { city: 'Riverside', state: 'CA' },
  '952': { city: 'Bloomington', state: 'MN' },
  '954': { city: 'Fort Lauderdale', state: 'FL' },
  '956': { city: 'Laredo', state: 'TX' },
  '959': { city: 'Hartford', state: 'CT' },
  '970': { city: 'Fort Collins', state: 'CO' },
  '971': { city: 'Portland', state: 'OR' },
  '972': { city: 'Dallas', state: 'TX' },
  '973': { city: 'Newark', state: 'NJ' },
  '978': { city: 'Lowell', state: 'MA' },
  '979': { city: 'Bryan', state: 'TX' },
  '980': { city: 'Charlotte', state: 'NC' },
  '984': { city: 'Raleigh', state: 'NC' },
  '985': { city: 'Hammond', state: 'LA' },
  '989': { city: 'Saginaw', state: 'MI' },
};

/**
 * Extract area code from a phone number
 */
export function extractAreaCode(phoneNumber: string): string | null {
  if (!phoneNumber) return null;
  
  // Remove all non-digit characters
  const digits = phoneNumber.replace(/\D/g, '');
  
  // Handle US/Canada numbers (10 or 11 digits)
  if (digits.length === 11 && digits.startsWith('1')) {
    return digits.slice(1, 4);
  } else if (digits.length === 10) {
    return digits.slice(0, 3);
  }
  
  return null;
}

/**
 * Get location information for a phone number based on area code
 */
export function getLocationFromPhone(phoneNumber: string): string | null {
  const areaCode = extractAreaCode(phoneNumber);
  if (!areaCode) return null;
  
  const locationInfo = areaCodeMap[areaCode];
  if (!locationInfo) return null;
  
  if (locationInfo.region) {
    return `${locationInfo.city}, ${locationInfo.state} (${locationInfo.region})`;
  }
  
  return `${locationInfo.city}, ${locationInfo.state}`;
}

/**
 * Get the appropriate phone number to use for location lookup based on call type
 */
function getLocationPhoneNumber(fromNumber: string | null, toNumber: string, callType?: string): string {
  // For outbound calls, we want the destination number (to_number)
  // For inbound/transfer calls, we want the caller number (from_number)
  if (callType === 'outbound') {
    return toNumber;
  }
  
  // For inbound and transfer calls, use from_number if available, otherwise fallback to to_number
  return fromNumber || toNumber;
}

/**
 * Get appropriate call type label for display
 */
function getCallTypeLabel(callType?: string): string {
  switch (callType) {
    case 'inbound':
      return 'Incoming Call';
    case 'outbound':
      return 'Outbound Call';
    case 'transfer':
      return 'Transferred Call';
    default:
      return 'Unknown Caller';
  }
}

/**
 * Generate enhanced caller display name when lead name is not available
 */
export function getEnhancedCallerDisplay(
  leadName: string | null, 
  fromNumber: string | null,
  toNumber: string,
  callType?: string
): {
  displayName: string;
  subtitle: string;
  hasLocation: boolean;
} {
  // If we have a lead name, use it with location in subtitle
  if (leadName && leadName.trim()) {
    const locationPhone = getLocationPhoneNumber(fromNumber, toNumber, callType);
    const location = getLocationFromPhone(locationPhone);
    return {
      displayName: leadName,
      subtitle: location || '',
      hasLocation: !!location
    };
  }
  
  // Enhanced fallback display
  const locationPhone = getLocationPhoneNumber(fromNumber, toNumber, callType);
  const location = getLocationFromPhone(locationPhone);
  const callTypeLabel = getCallTypeLabel(callType);
  
  // Always put location in subtitle for consistency
  return {
    displayName: callTypeLabel,
    subtitle: location || '',
    hasLocation: !!location
  };
}