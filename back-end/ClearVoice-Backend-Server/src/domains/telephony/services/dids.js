import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();
import { decrypt } from '../../../shared/encryption.js';
import DIDService from './DIDService.js';
import { BillingService } from '../../billing/services/BillingService.js';
import AuditService from '../../organizations/services/AuditService.js';
import DIDCallLimitService from './DIDCallLimitService.js';
import CampaignLogger from '../../../../utils/CampaignLogger.js';
import { DISABLE_DID_LOOKUP_LOGS } from '../../../shared/logging-config.js';
import TwilioProvisioningService from '../../organizations/services/TwilioProvisioningService.js';

// In-memory cooldown tracker for auto-provisioning attempts
const autoProvisioningCooldowns = new Map();

// Supabase configuration - Use SERVICE_ROLE_KEY for backend operations to bypass RLS
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://tlknuakuqrqktrjrfogv.supabase.co';
// Validate required environment variables
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);  // Export the client

// Twilio configuration
// const DEFAULT_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER; // Removed global default
const MASTER_TWILIO_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID; // Corrected name
const MASTER_TWILIO_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;  // Corrected name

// Import twilio client
import twilio from 'twilio';

// Function to get a Twilio client for a specific organization's subaccount

export async function getTwilioClientForOrganization(organization_id) {
    if (!organization_id) {
        throw new Error('organization_id is required to get Twilio client for subaccount.');
    }
    const { data: orgCredentials, error: credError } = await supabase
        .from('organizations')
        .select('twilio_account_sid, twilio_auth_token, twilio_api_key, twilio_api_secret')
        .eq('id', organization_id)
        .single();

    if (credError || !orgCredentials || !orgCredentials.twilio_account_sid) {
        console.error(`Error fetching Twilio credentials for organization ${organization_id}:`, credError || 'Credentials not found');
        throw new Error(`Twilio credentials not configured for organization ${organization_id}.`);
    }

    // Prefer API Key/Secret if present (decrypt if needed)
    if (orgCredentials.twilio_api_key && orgCredentials.twilio_api_secret) {
        let decryptedApiSecret = orgCredentials.twilio_api_secret;
        if (typeof decrypt === 'function') {
            try {
                decryptedApiSecret = decrypt(orgCredentials.twilio_api_secret);
            } catch (e) {
                console.error(`Failed to decrypt Twilio API secret for org ${organization_id}:`, e);
                throw new Error('Failed to decrypt Twilio API secret.');
            }
        }
        return twilio(
            orgCredentials.twilio_api_key,
            decryptedApiSecret,
            { accountSid: orgCredentials.twilio_account_sid }
        );
    }

    // Fallback to Auth Token (legacy, decrypt if needed)
    if (orgCredentials.twilio_auth_token) {
        let decryptedAuthToken = orgCredentials.twilio_auth_token;
        if (typeof decrypt === 'function') {
            try {
                decryptedAuthToken = decrypt(orgCredentials.twilio_auth_token);
            } catch (e) {
                console.error(`Failed to decrypt Twilio Auth Token for org ${organization_id}:`, e);
                throw new Error('Failed to decrypt Twilio Auth Token.');
            }
        }
        return twilio(orgCredentials.twilio_account_sid, decryptedAuthToken);
    }

    throw new Error(`No valid Twilio credentials found for organization ${organization_id}.`);
}

// The global twilioClient might be for master account operations or could be removed if all ops are subaccount based.
// For now, let's assume it might still be used for non-org-specific Twilio tasks.
let masterTwilioClient = null;

// Only initialize Twilio client if credentials are available (for production)
if (MASTER_TWILIO_ACCOUNT_SID && MASTER_TWILIO_AUTH_TOKEN) {
    try {
        masterTwilioClient = twilio(MASTER_TWILIO_ACCOUNT_SID, MASTER_TWILIO_AUTH_TOKEN);
        console.log('[Twilio] Master client initialized successfully');
    } catch (error) {
        console.warn('[Twilio] Failed to initialize master client:', error.message);
    }
} else {
    console.warn('[Twilio] Master credentials not configured. Twilio functionality will be limited in development mode.');
}

// Initialize service instances
const didService = new DIDService(supabase);
const billingService = new BillingService(supabase);
const auditService = new AuditService(supabase);

// NEGATIVE CACHE for failed area code lookups
// Stores area codes that have NO available DIDs to avoid repeated DB queries
// Format: Map<'areaCode:organizationId', { timestamp, attemptedFallbacks }>
const negativeAreaCodeCache = new Map();
const NEGATIVE_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Helper function to check negative cache
function isAreaCodeCached(areaCode, organization_id) {
    const cacheKey = `${areaCode}:${organization_id}`;
    const cached = negativeAreaCodeCache.get(cacheKey);
    
    if (!cached) return false;
    
    // Check if cache entry is still valid (within TTL)
    const isExpired = (Date.now() - cached.timestamp) > NEGATIVE_CACHE_TTL;
    if (isExpired) {
        negativeAreaCodeCache.delete(cacheKey);
        return false;
    }
    
    return true;
}

// Helper function to add to negative cache
function cacheNoAvailableDIDs(areaCode, organization_id, attemptedFallbacks = []) {
    const cacheKey = `${areaCode}:${organization_id}`;
    negativeAreaCodeCache.set(cacheKey, {
        timestamp: Date.now(),
        attemptedFallbacks
    });
    
    if (!DISABLE_DID_LOOKUP_LOGS) {
        console.log(`📝 Cached negative result: No DIDs for area code ${areaCode} (org ${organization_id}), tried fallbacks: ${attemptedFallbacks.join(', ')}`);
    }
}


// COMPREHENSIVE GEOGRAPHIC AREA CODE FALLBACK MAP
// Each area code has up to 5 fallback options based on geographic proximity, metro relationships, and state boundaries
// Format: 'targetAreaCode': ['priority1', 'priority2', 'priority3', 'priority4', 'priority5']
const areaCodeFallbackMap = {
    // === MICHIGAN (Detroit Metro) ===
    '313': ['248', '586', '734', '810', '947'], // Detroit → Oakland → Macomb → SW Metro → N. Suburbs → Flint
    '248': ['586', '313', '947', '734', '810'], // Oakland → Macomb → Detroit → SW Metro → Flint
    '586': ['248', '313', '947', '734', '810'], // Macomb → Oakland → Detroit → SW Metro → Flint
    '734': ['313', '248', '586', '947', '810'], // Ann Arbor/SW → Detroit → Oakland → Macomb → Flint
    '810': ['248', '586', '947', '313', '734'], // Flint → Oakland → Macomb → Detroit → SW Metro
    '947': ['248', '586', '313', '734', '810'], // Oakland overlay → Macomb → Detroit → SW Metro → Flint
    '269': ['616', '517', '231', '810', '248'], // SW Michigan → Grand Rapids → Lansing → N. Michigan
    '517': ['517', '734', '313', '248', '616'], // Lansing → SW Metro → Detroit → Oakland → Grand Rapids
    '616': ['269', '231', '517', '248', '586'], // Grand Rapids → SW MI → N. Michigan → Lansing
    '231': ['616', '906', '269', '517', '248'], // N. Michigan → Grand Rapids → UP → SW Michigan
    '906': ['715', '231', '616', '218', '920'], // Upper Peninsula → N. Wisconsin → N. Michigan
    '989': ['810', '517', '248', '231', '616'], // Central Michigan → Flint → Lansing
    
    // === NEW YORK (NYC Metro) ===
    '212': ['646', '917', '332', '718', '347'], // Manhattan → Manhattan overlays → Outer boroughs
    '646': ['212', '917', '332', '718', '347'], // Manhattan overlay → Original → Citywide → Outer
    '332': ['212', '646', '917', '718', '347'], // Manhattan newest → Older Manhattan → Outer
    '917': ['212', '646', '718', '347', '929'], // Citywide → Manhattan → Outer boroughs
    '718': ['347', '917', '929', '212', '646'], // Outer boroughs → Overlays → Manhattan
    '347': ['718', '917', '929', '212', '646'], // Outer overlay → Original → Citywide → Manhattan
    '929': ['718', '347', '917', '212', '646'], // Outer newest → Older outer → Manhattan
    '516': ['631', '914', '845', '718', '347'], // Long Island Nassau → Suffolk → Westchester → Outer NYC
    '631': ['516', '914', '718', '347', '845'], // Long Island Suffolk → Nassau → Westchester → NYC
    '914': ['845', '203', '475', '516', '631'], // Westchester → Hudson Valley → CT → Long Island
    '845': ['914', '862', '973', '201', '551'], // Hudson Valley → Westchester → North NJ
    '315': ['585', '607', '716', '518', '613'], // Syracuse → Rochester → Southern Tier → Albany → Ontario
    '585': ['716', '315', '607', '518', '716'], // Rochester → Buffalo → Syracuse → Southern Tier
    '607': ['315', '585', '518', '607', '570'], // Southern Tier → Syracuse → Rochester → Albany → PA
    '716': ['585', '716', '315', '905', '289'], // Buffalo → Rochester → Syracuse → Ontario
    '518': ['518', '802', '413', '315', '603'], // Albany → Vermont → W. Mass → Syracuse
    
    // === CALIFORNIA (Los Angeles) ===
    '213': ['323', '310', '424', '818', '747'], // Downtown LA → Central overlay → West LA → Valley
    '323': ['213', '310', '424', '626', '818'], // Central LA → Downtown → West → East → Valley
    '310': ['424', '213', '323', '818', '562'], // West LA → Overlay → Downtown → Central → Valley
    '424': ['310', '213', '323', '818', '747'], // West overlay → Original → Downtown → Valley
    '818': ['747', '213', '323', '818', '661'], // Valley → Overlay → Central → Downtown → N. LA County
    '747': ['818', '213', '323', '310', '661'], // Valley overlay → Original → Central → West
    '626': ['323', '213', '818', '747', '909'], // East LA/Pasadena → Central → Downtown → Valley
    '562': ['714', '310', '424', '213', '323'], // SE LA/LB → Orange → West LA → Downtown
    '661': ['818', '747', '805', '559', '213'], // N. LA County → Valley → Ventura → Central Valley
    
    // === CALIFORNIA (SF Bay Area) ===
    '415': ['628', '510', '341', '408', '669'], // SF → SF overlay → East Bay → South Bay
    '628': ['415', '510', '341', '408', '669'], // SF overlay → Original → East Bay → South Bay
    '510': ['341', '415', '628', '925', '408'], // East Bay → Overlay → SF → Contra Costa → South Bay
    '341': ['510', '925', '415', '628', '408'], // East Bay overlay → Original → Contra Costa → SF
    '408': ['669', '415', '628', '510', '650'], // San Jose → Overlay → SF → East Bay → Peninsula
    '669': ['408', '415', '628', '510', '831'], // South Bay overlay → Original → SF → East Bay
    '650': ['415', '628', '408', '669', '510'], // Peninsula → SF → South Bay → East Bay
    '925': ['510', '341', '415', '628', '707'], // Contra Costa → East Bay → SF → North Bay
    '707': ['415', '628', '510', '925', '530'], // North Bay → SF → East Bay → Far North
    '831': ['408', '669', '650', '415', '805'], // Monterey/Santa Cruz → South Bay → Peninsula → SF
    
    // === CALIFORNIA (San Diego) ===
    '619': ['858', '760', '442', '951', '909'], // SD Central → SD North → N. County → Riverside → Inland
    '858': ['619', '760', '442', '951', '909'], // SD North → SD Central → N. County → Inland Empire
    '760': ['442', '619', '858', '951', '909'], // N. San Diego County → Overlay → SD → Inland
    '442': ['760', '619', '858', '951', '760'], // N. County overlay → Original → SD → Inland
    
    // === TEXAS (Dallas) ===
    '214': ['972', '469', '945', '817', '682'], // Dallas → Overlays → Fort Worth
    '972': ['214', '469', '945', '817', '682'], // Dallas overlay → Original → Fort Worth
    '469': ['214', '972', '945', '817', '682'], // Dallas overlay → Originals → Fort Worth
    '945': ['214', '972', '469', '817', '682'], // Dallas newest → Older Dallas → Fort Worth
    '817': ['682', '214', '972', '469', '940'], // Fort Worth → Overlay → Dallas → N. Texas
    '682': ['817', '214', '972', '469', '940'], // Fort Worth overlay → Original → Dallas
    '940': ['817', '682', '214', '469', '903'], // N. Texas → Fort Worth → Dallas → E. Texas
    '903': ['214', '469', '972', '430', '469'], // E. Texas → Dallas → Overlays
    
    // === TEXAS (Houston) ===
    '713': ['281', '832', '346', '621', '409'], // Houston → Overlays → Galveston
    '281': ['713', '832', '346', '621', '409'], // Houston overlay → Original → Others
    '832': ['713', '281', '346', '621', '713'], // Houston overlay → Originals
    '346': ['713', '281', '832', '621', '713'], // Houston overlay → Older codes
    '621': ['713', '281', '832', '346', '409'], // Houston newest → Older codes → Galveston
    '409': ['713', '281', '832', '346', '621'], // Galveston → Houston codes
    '936': ['713', '281', '832', '409', '903'], // N. Houston → Houston metro → E. Texas
    
    // === TEXAS (San Antonio & Austin) ===
    '210': ['726', '830', '512', '737', '737'], // San Antonio → Overlay → Austin
    '726': ['210', '830', '512', '737', '830'], // SA overlay → Original → Austin
    '512': ['737', '210', '726', '830', '979'], // Austin → Overlay → SA → Central TX
    '737': ['512', '210', '726', '830', '979'], // Austin overlay → Original → SA
    '830': ['210', '726', '512', '737', '361'], // Hill Country → SA → Austin → Coast
    
    // === ILLINOIS (Chicago) ===
    '312': ['773', '872', '708', '464', '630'], // Downtown Chicago → Rest of Chicago → S. Suburbs → W. Suburbs
    '773': ['312', '872', '708', '847', '224'], // Chicago → Downtown overlay → Suburbs
    '872': ['312', '773', '708', '847', '630'], // Chicago overlay → Originals → Suburbs
    '708': ['464', '773', '312', '630', '331'], // S. Suburbs → Overlay → Chicago → W. Suburbs
    '464': ['708', '773', '312', '630', '872'], // S. Suburbs overlay → Original → Chicago
    '630': ['331', '708', '464', '312', '773'], // W. Suburbs → Overlay → S. Suburbs → Chicago
    '331': ['630', '708', '464', '773', '312'], // W. Suburbs overlay → Original → S. Suburbs → Chicago
    '847': ['224', '773', '312', '872', '630'], // N. Suburbs → Overlay → Chicago → W. Suburbs
    '224': ['847', '773', '312', '872', '630'], // N. Suburbs overlay → Original → Chicago
    '815': ['779', '630', '331', '815', '608'], // Rockford/Joliet → Overlay → W. Suburbs → Wisconsin
    '779': ['815', '630', '331', '708', '608'], // N. IL overlay → Original → Suburbs
    
    // === FLORIDA (Miami) ===
    '305': ['786', '645', '561', '954', '754'], // Miami → Overlays → Palm Beach → Ft. Laud
    '786': ['305', '645', '954', '754', '561'], // Miami overlay → Original → Ft. Laud → Palm Beach
    '645': ['305', '786', '954', '754', '561'], // Miami newest → Older Miami → Ft. Laud
    '954': ['754', '305', '786', '561', '772'], // Ft. Lauderdale → Overlay → Miami → Palm Beach
    '754': ['954', '305', '786', '561', '772'], // Ft. Laud overlay → Original → Miami
    '561': ['305', '786', '772', '954', '754'], // Palm Beach → Miami → Treasure Coast → Ft. Laud
    
    // === FLORIDA (Orlando & Tampa) ===
    '407': ['321', '689', '727', '813', '656'], // Orlando → Overlay → Space Coast → Tampa
    '321': ['407', '689', '386', '727', '813'], // Space Coast → Orlando → N. Central → Tampa
    '689': ['407', '321', '352', '813', '727'], // Orlando newest → Space Coast → Tampa
    '813': ['656', '727', '352', '407', '321'], // Tampa → Overlay → Clearwater → Orlando
    '656': ['813', '727', '352', '407', '941'], // Tampa overlay → Original → Clearwater
    '727': ['813', '656', '352', '941', '407'], // Clearwater/St. Pete → Tampa → Sarasota
    '941': ['727', '813', '656', '239', '352'], // Sarasota/Bradenton → Tampa Bay → SW Florida
    '239': ['941', '813', '727', '305', '786'], // SW Florida/Naples → Sarasota → Tampa → Miami
    
    // === PENNSYLVANIA (Philadelphia) ===
    '215': ['267', '445', '484', '610', '835'], // Philadelphia → Overlays → Suburbs
    '267': ['215', '445', '484', '610', '835'], // Philly overlay → Original → Suburbs
    '445': ['215', '267', '484', '610', '835'], // Philly newest → Older Philly → Suburbs
    '610': ['484', '835', '215', '267', '717'], // Philly suburbs → Overlays → City → Harrisburg
    '484': ['610', '835', '215', '267', '717'], // Suburbs overlay → Original → City
    '835': ['610', '484', '215', '267', '717'], // Suburbs newest → Older → City
    '717': ['610', '484', '215', '267', '570'], // Harrisburg → Philly suburbs → NE PA
    '412': ['878', '724', '878', '304', '330'], // Pittsburgh → Overlays → WV → Ohio
    '878': ['412', '724', '304', '330', '614'], // Pittsburgh overlay → Original → Surrounds
    '724': ['878', '412', '304', '330', '740'], // Pittsburgh suburbs → City → WV → Ohio
    
    // === OHIO (Major Cities) ===
    '216': ['440', '234', '330', '419', '567'], // Cleveland → Suburbs → Akron → Toledo
    '440': ['216', '234', '330', '436', '234'], // Cleveland suburbs → City → Akron
    '436': ['440', '216', '234', '330', '216'], // Cleveland suburbs overlay → City → Akron
    '330': ['234', '216', '440', '234', '724'], // Akron/Canton → Overlays → Cleveland → Pittsburgh
    '234': ['330', '216', '440', '330', '614'], // Akron overlay → Original → Cleveland
    '419': ['567', '567', '734', '313', '248'], // Toledo → Overlay → SE Michigan
    '567': ['419', '734', '313', '248', '586'], // Toledo overlay → Original → Michigan
    '614': ['380', '740', '937', '513', '234'], // Columbus → Overlay → SW OH → Cincinnati → Akron
    '380': ['614', '740', '937', '513', '330'], // Columbus overlay → Original → SW → Cincinnati
    '513': ['283', '859', '937', '614', '812'], // Cincinnati → Overlay → N. Kentucky → Dayton → Columbus
    '283': ['513', '859', '937', '614', '859'], // Cincinnati overlay → Original → N. KY → Dayton
    '937': ['326', '513', '283', '614', '380'], // Dayton/Springfield → Overlay → Cincinnati → Columbus
    '326': ['937', '513', '614', '859', '283'], // Dayton overlay → Original → Cincinnati → Columbus
    
    // === MASSACHUSETTS (Boston) ===
    '617': ['857', '781', '339', '508', '774'], // Boston → Overlay → Inner suburbs → Metro West
    '857': ['617', '781', '339', '508', '774'], // Boston overlay → Original → Suburbs
    '781': ['339', '617', '857', '508', '774'], // Inner suburbs → Overlay → Boston → Metro West
    '339': ['781', '617', '857', '508', '774'], // Suburbs overlay → Original → Boston
    '508': ['774', '508', '617', '857', '401'], // Metro West/Cape → Overlay → Boston → RI
    '774': ['508', '617', '857', '401', '781'], // Metro West overlay → Original → Boston → RI
    '413': ['860', '518', '802', '603', '617'], // W. Mass → CT → Albany → VT → Boston
    '978': ['351', '603', '978', '617', '857'], // N. Suburbs/Lowell → Overlay → NH → Boston
    '351': ['978', '603', '617', '857', '781'], // N. Suburbs overlay → Original → NH → Boston
    
    // === WASHINGTON (Seattle) ===
    '206': ['564', '425', '253', '360', '509'], // Seattle → Overlay → Eastside → Tacoma → WA
    '564': ['206', '425', '253', '360', '509'], // Seattle overlay → Original → Eastside
    '425': ['206', '564', '253', '360', '509'], // Eastside/Bellevue → Seattle → Tacoma
    '253': ['206', '564', '425', '360', '509'], // Tacoma/South Sound → Seattle → Eastside
    '360': ['564', '206', '425', '253', '503'], // SW WA/Olympia → Seattle → Tacoma → Portland
    '509': ['564', '206', '425', '253', '208'], // E. Washington → Seattle → Idaho
    
    // === ARIZONA (Phoenix) ===
    '602': ['480', '623', '520', '928', '575'], // Phoenix → Overlays (boundary eliminated) → Tucson → N. AZ
    '480': ['602', '623', '520', '928', '702'], // Phoenix overlay → Others → Tucson → Vegas
    '623': ['602', '480', '520', '928', '702'], // Phoenix overlay → Others → Tucson → Vegas
    '520': ['928', '602', '480', '623', '575'], // Tucson → N. Arizona → Phoenix → NM
    '928': ['520', '602', '480', '623', '505'], // N. Arizona → Tucson → Phoenix → NM
    
    // === COLORADO (Denver) ===
    '303': ['720', '970', '719', '505', '307'], // Denver → Overlay → N. CO → CO Springs → NM → WY
    '720': ['303', '970', '719', '505', '307'], // Denver overlay → Original → N. CO
    '970': ['303', '720', '719', '307', '505'], // N. Colorado → Denver → CO Springs → WY
    '719': ['303', '720', '970', '505', '575'], // CO Springs → Denver → N. CO → NM
    
    // === GEORGIA (Atlanta) ===
    '404': ['678', '470', '770', '943', '706'], // Atlanta → Overlays → Suburbs → N. Georgia
    '678': ['404', '470', '770', '943', '706'], // Atlanta overlay → Original → Suburbs
    '470': ['404', '678', '770', '943', '706'], // Atlanta overlay → Older → Suburbs
    '770': ['678', '470', '404', '943', '706'], // Atlanta suburbs → City overlays → N. GA
    '943': ['770', '678', '470', '404', '706'], // Suburbs overlay → City → N. GA
    '706': ['762', '404', '678', '770', '423'], // N. Georgia/Augusta → Overlays → Atlanta → Chattanooga
    '762': ['706', '404', '678', '770', '423'], // N. GA overlay → Original → Atlanta
    '912': ['229', '478', '706', '904', '386'], // Savannah → SW GA → N. GA → Jacksonville
    
    // === NORTH CAROLINA (Charlotte & Raleigh) ===
    '704': ['980', '828', '919', '984', '336'], // Charlotte → Overlay → W. NC → Raleigh → Greensboro
    '980': ['704', '828', '919', '984', '336'], // Charlotte overlay → Original → W. NC → Raleigh
    '828': ['704', '980', '336', '864', '423'], // W. NC/Asheville → Charlotte → Greensboro → Greenville SC
    '919': ['984', '984', '336', '704', '910'], // Raleigh → Overlay → Greensboro → Charlotte
    '984': ['919', '336', '704', '980', '910'], // Raleigh overlay → Original → Greensboro → Charlotte
    '336': ['743', '919', '984', '704', '980'], // Greensboro/Winston-Salem → Overlay → Raleigh → Charlotte
    '743': ['336', '919', '984', '704', '980'], // Greensboro overlay → Original → Raleigh → Charlotte
    '910': ['252', '919', '984', '704', '843'], // Fayetteville/Wilmington → E. NC → Raleigh → Charlotte → SC
    '252': ['910', '919', '984', '252', '757'], // E. NC → Wilmington → Raleigh → Virginia
    
    // === TENNESSEE ===
    '615': ['629', '931', '423', '865', '931'], // Nashville → Overlay → Middle TN → Chattanooga → Knoxville
    '629': ['615', '931', '423', '865', '256'], // Nashville overlay → Original → Middle TN → Chattanooga
    '423': ['729', '865', '615', '629', '706'], // Chattanooga → Overlay → Knoxville → Nashville → GA
    '729': ['423', '865', '615', '629', '706'], // Chattanooga overlay → Original → Knoxville → Nashville
    '865': ['423', '729', '615', '629', '828'], // Knoxville → Chattanooga → Nashville → W. NC
    '901': ['731', '662', '870', '615', '629'], // Memphis → W. TN → MS → AR → Nashville
    '731': ['901', '270', '618', '662', '615'], // W. TN → Memphis → W. KY → S. IL → MS
    
    // === VIRGINIA & DC ===
    '703': ['571', '202', '301', '240', '410'], // N. Virginia → Overlay → DC → MD
    '571': ['703', '202', '301', '240', '410'], // N. VA overlay → Original → DC → MD
    '202': ['703', '571', '301', '240', '410'], // DC → N. VA → MD
    '757': ['948', '804', '252', '910', '252'], // Hampton Roads → Overlay → Richmond → E. NC
    '948': ['757', '804', '686', '252', '910'], // Hampton Roads overlay → Original → Richmond → E. NC
    '804': ['686', '757', '948', '540', '434'], // Richmond → Overlay → Hampton Roads → Central VA
    '686': ['804', '757', '948', '540', '434'], // Richmond overlay → Original → Hampton Roads
    '540': ['434', '304', '681', '703', '571'], // W. Virginia → Central VA → WV → N. VA
    '434': ['540', '804', '686', '919', '984'], // Central VA → W. VA → Richmond → Raleigh
    
    // === MARYLAND & DELAWARE ===
    '301': ['240', '202', '703', '571', '410'], // W. Maryland → Overlay → DC → N. VA → E. MD
    '240': ['301', '202', '703', '571', '410'], // W. MD overlay → Original → DC → N. VA
    '410': ['443', '667', '301', '240', '302'], // E. Maryland/Baltimore → Overlays → W. MD → Delaware
    '443': ['410', '667', '301', '240', '302'], // E. MD overlay → Original → W. MD → DE
    '667': ['410', '443', '301', '240', '302'], // E. MD overlay → Older → W. MD → DE
    '302': ['410', '443', '667', '609', '856'], // Delaware → E. MD → S. NJ
    
    // === NEW JERSEY ===
    '201': ['551', '973', '862', '212', '646'], // N. NJ/Hudson → Overlay → Newark → NYC
    '551': ['201', '973', '862', '212', '646'], // N. NJ overlay → Original → Newark → NYC
    '973': ['862', '201', '551', '212', '646'], // Newark → Overlay → N. NJ → NYC
    '862': ['973', '201', '551', '212', '646'], // Newark overlay → Original → N. NJ → NYC
    '908': ['732', '848', '609', '856', '215'], // Central NJ → Overlays → S. NJ → Philly
    '732': ['848', '908', '609', '856', '212'], // Central NJ → Overlay → S. NJ → NYC
    '848': ['732', '908', '609', '856', '212'], // Central NJ overlay → Original → S. NJ
    '609': ['640', '856', '732', '848', '215'], // S. NJ → Overlay → Central → Philly
    '640': ['609', '856', '732', '848', '267'], // S. NJ overlay → Original → Central → Philly
    '856': ['609', '640', '215', '267', '302'], // S. NJ → Atlantic City → Philly → DE
    
    // === CONNECTICUT ===
    '203': ['475', '860', '959', '914', '845'], // SW CT/New Haven → Overlays → Hartford → Westchester
    '475': ['203', '860', '959', '914', '845'], // SW CT overlay → Original → Hartford → NY
    '860': ['959', '203', '475', '413', '401'], // Hartford → Overlay → SW CT → W. Mass → RI
    '959': ['860', '203', '475', '413', '401'], // Hartford overlay → Original → SW CT → MA → RI
    
    // === RHODE ISLAND ===
    '401': ['508', '774', '860', '959', '617'], // Rhode Island → SE Mass → CT → Boston
    
    // === MINNESOTA (Twin Cities) ===
    '612': ['763', '952', '651', '320', '218'], // Minneapolis → N. Suburbs → S. Suburbs → St. Paul → Outstate
    '763': ['612', '952', '651', '218', '320'], // N. Suburbs → Minneapolis → S. Suburbs → St. Paul
    '952': ['612', '763', '651', '507', '218'], // S. Suburbs → Minneapolis → N. Suburbs → St. Paul
    '651': ['612', '763', '952', '218', '715'], // St. Paul → Minneapolis → Suburbs → N. MN → W. WI
    '507': ['952', '612', '651', '608', '515'], // S. Minnesota → Twin Cities → S. WI → Iowa
    '218': ['320', '612', '651', '715', '906'], // N. Minnesota → Central MN → Twin Cities → N. WI → UP
    '320': ['612', '763', '218', '651', '507'], // Central MN → Twin Cities → N. MN
    
    // === WISCONSIN ===
    '414': ['262', '920', '608', '715', '312'], // Milwaukee → Overlay → Suburbs → Madison → N. WI → Chicago
    '262': ['414', '920', '608', '715', '847'], // Milwaukee suburbs → City → Madison → N. WI → Chicago suburbs
    '608': ['262', '414', '920', '319', '563'], // Madison → Milwaukee → Green Bay → Iowa
    '920': ['262', '414', '608', '715', '906'], // Green Bay → Milwaukee → Madison → N. WI → UP
    '715': ['534', '218', '906', '920', '608'], // N. Wisconsin → Overlay → N. MN → UP → Green Bay
    '534': ['715', '218', '906', '920', '608'], // N. WI overlay → Original → N. MN → UP
    
    // === MISSOURI ===
    '314': ['636', '573', '235', '217', '618'], // St. Louis → Overlay → Suburbs → Central MO → IL
    '636': ['314', '573', '235', '618', '217'], // St. Louis suburbs → City → Central MO → IL
    '816': ['975', '913', '660', '785', '913'], // Kansas City → Overlay → KS side → N. MO → KS
    '975': ['816', '913', '660', '785', '316'], // KC overlay → Original → KS side → N. MO
    '417': ['660', '870', '479', '501', '918'], // Springfield → N. MO → AR
    '573': ['235', '314', '636', '660', '217'], // Central/SE MO → Overlay → St. Louis → N. MO → IL
    '235': ['573', '314', '636', '660', '870'], // Central MO overlay → Original → St. Louis → AR
    
    // === KANSAS ===
    '316': ['620', '785', '913', '816', '975'], // Wichita → Overlay → SW KS → Topeka → Kansas City
    '620': ['316', '785', '913', '417', '918'], // SW Kansas → Wichita → Topeka → KC → MO
    '785': ['913', '816', '975', '316', '402'], // Topeka/N. KS → KC → Wichita → NE
    '913': ['816', '975', '785', '660', '913'], // KC Kansas side → KC MO → Topeka → N. MO
    
    // === KENTUCKY ===
    '502': ['270', '812', '513', '859', '606'], // Louisville → Overlay → W. KY → S. IN → Cincinnati → Lexington
    '270': ['364', '812', '931', '618', '502'], // W. Kentucky → Overlay → S. IN → TN → S. IL → Louisville
    '364': ['270', '812', '931', '618', '502'], // W. KY overlay → Original → S. IN → TN
    '859': ['513', '283', '937', '606', '740'], // Lexington/N. KY → Cincinnati → Dayton → E. KY → OH
    '606': ['859', '304', '681', '423', '865'], // E. Kentucky → Lexington → WV → Chattanooga → Knoxville
    
    // === INDIANA ===
    '317': ['463', '765', '812', '513', '937'], // Indianapolis → Overlay → Central IN → S. IN → Cincinnati
    '463': ['317', '765', '812', '513', '937'], // Indy overlay → Original → Central → S. IN → Cincinnati
    '260': ['765', '574', '269', '419', '567'], // Fort Wayne → Central IN → N. IN → W. MI → Toledo
    '574': ['260', '765', '219', '312', '773'], // South Bend/N. IN → Fort Wayne → Central → NW IN → Chicago
    '219': ['574', '260', '312', '773', '708'], // NW Indiana → South Bend → Fort Wayne → Chicago
    '812': ['317', '463', '502', '270', '618'], // S. Indiana → Indianapolis → Louisville → W. KY → S. IL
    '765': ['317', '463', '260', '574', '937'], // Central Indiana → Indianapolis → Fort Wayne → South Bend
    
    // === IOWA ===
    '515': ['641', '319', '563', '712', '402'], // Des Moines → Overlay → Central IA → E. IA → W. IA → NE
    '641': ['515', '319', '563', '712', '608'], // Central Iowa → Des Moines → E. IA → W. IA → WI
    '319': ['563', '641', '515', '608', '309'], // E. Iowa → Overlay → Central → Des Moines → WI → IL
    '563': ['319', '641', '515', '608', '608'], // E. Iowa → Cedar Rapids → Central → Des Moines → WI
    '712': ['515', '641', '402', '308', '605'], // W. Iowa → Des Moines → Central → NE → SD
    
    // === NEBRASKA ===
    '402': ['531', '308', '712', '605', '785'], // Omaha/E. NE → Overlay → W. NE → W. IA → SD → KS
    '531': ['402', '308', '712', '605', '316'], // Omaha overlay → Original → W. NE → IA → SD
    '308': ['402', '531', '605', '307', '712'], // W. Nebraska → Omaha → SD → WY → W. IA
    
    // === SOUTH DAKOTA & NORTH DAKOTA ===
    '605': ['308', '402', '507', '218', '701'], // South Dakota → W. NE → Omaha → S. MN → N. MN → ND
    '701': ['605', '218', '320', '406', '307'], // North Dakota → SD → N. MN → MT → WY
    
    // === MONTANA & WYOMING ===
    '406': ['701', '208', '509', '605', '307'], // Montana → ND → ID → E. WA → SD → WY
    '307': ['406', '701', '605', '208', '303'], // Wyoming → MT → ND → SD → ID → Denver
    
    // === IDAHO ===
    '208': ['509', '406', '435', '801', '775'], // Idaho → E. WA → MT → UT → NV
    
    // === UTAH ===
    '801': ['385', '435', '208', '307', '702'], // Salt Lake City → Overlay → Rest of UT → ID → WY → Vegas
    '385': ['801', '435', '208', '702', '720'], // SLC overlay → Original → Rest of UT → ID → Vegas
    '435': ['801', '385', '208', '307', '702'], // Rest of Utah → SLC → ID → WY → Vegas
    
    // === NEVADA (Las Vegas & Reno) ===
    '702': ['725', '775', '480', '602', '213'], // Las Vegas → Overlay → Reno → Phoenix → LA
    '725': ['702', '775', '480', '602', '213'], // Vegas overlay → Original → Reno → Phoenix
    '775': ['702', '725', '530', '916', '208'], // Reno → Vegas → N. CA → Sacramento → ID
    
    // === OREGON ===
    '503': ['971', '458', '541', '360', '206'], // Portland → Overlays → Rest of OR → SW WA → Seattle
    '971': ['503', '458', '541', '360', '206'], // Portland overlay → Original → Rest of OR
    '458': ['503', '971', '541', '360', '564'], // Portland overlay → Older → Rest of OR → SW WA
    '541': ['503', '971', '458', '775', '208'], // Rest of Oregon → Portland → Reno → ID
    
    // === NEW MEXICO ===
    '505': ['575', '928', '520', '915', '432'], // Albuquerque → Overlay → N. AZ → Tucson → El Paso → W. TX
    '575': ['505', '928', '520', '915', '432'], // Rest of NM → Albuquerque → AZ → El Paso
    
    // === OKLAHOMA ===
    '405': ['572', '918', '539', '316', '620'], // Oklahoma City → Overlay → Tulsa → KS
    '572': ['405', '918', '539', '580', '316'], // OKC overlay → Original → Tulsa → S. OK → KS
    '918': ['539', '405', '572', '479', '316'], // Tulsa → Overlay → OKC → AR → KS
    '539': ['918', '405', '572', '316', '479'], // Tulsa overlay → Original → OKC → KS → AR
    '580': ['405', '572', '940', '817', '682'], // S. Oklahoma → OKC → N. TX → Fort Worth
    
    // === ARKANSAS ===
    '501': ['870', '327', '479', '573', '235'], // Little Rock → Overlays → E. AR → NW AR → MO
    '870': ['327', '501', '479', '662', '731'], // E. Arkansas → Overlay → Little Rock → NW AR → MS → W. TN
    '327': ['501', '870', '479', '573', '235'], // AR overlay → Little Rock → E. AR → NW AR → MO
    '479': ['501', '870', '918', '539', '417'], // NW Arkansas → Little Rock → E. AR → Tulsa → Springfield
    
    // === LOUISIANA ===
    '504': ['985', '225', '337', '318', '601'], // New Orleans → Overlay → N. Shore → Baton Rouge → Rest
    '985': ['504', '225', '228', '601', '662'], // N. Shore → New Orleans → Baton Rouge → MS
    '225': ['504', '985', '337', '601', '662'], // Baton Rouge → New Orleans → N. Shore → Lafayette → MS
    '337': ['225', '504', '985', '409', '936'], // Lafayette/SW LA → Baton Rouge → New Orleans → E. TX
    '318': ['337', '870', '327', '601', '662'], // N. Louisiana → Lafayette → E. AR → MS
    
    // === MISSISSIPPI ===
    '601': ['769', '662', '228', '985', '504'], // Jackson → Overlay → N. MS → Gulf Coast → New Orleans
    '769': ['601', '662', '228', '985', '225'], // Jackson overlay → Original → N. MS → Gulf → LA
    '662': ['601', '769', '870', '327', '731'], // N. Mississippi → Jackson → E. AR → W. TN
    '228': ['601', '769', '985', '504', '251'], // Gulf Coast → Jackson → New Orleans → Mobile
    
    // === ALABAMA ===
    '205': ['659', '256', '938', '334', '483'], // Birmingham → Overlay → N. AL → Rest of state
    '659': ['205', '256', '938', '334', '483'], // Birmingham overlay → Original → N. AL
    '256': ['938', '205', '659', '423', '865'], // N. Alabama → Overlay → Birmingham → Chattanooga → Knoxville
    '938': ['256', '205', '659', '423', '615'], // N. AL overlay → Original → Birmingham → Chattanooga
    '334': ['483', '850', '229', '478', '912'], // Montgomery/SE AL → Overlay → Panhandle FL → GA
    '483': ['334', '850', '229', '478', '251'], // Montgomery overlay → Original → Panhandle → GA
    '251': ['228', '601', '850', '334', '483'], // Mobile → Gulf Coast MS → Panhandle → Montgomery
    
    // === SOUTH CAROLINA ===
    '803': ['839', '864', '821', '980', '704'], // Columbia → Overlay → Greenville → Charlotte
    '839': ['803', '864', '821', '704', '980'], // Columbia overlay → Original → Greenville → Charlotte
    '843': ['854', '910', '252', '912', '229'], // Charleston/Coast → Overlay → Wilmington NC → Savannah
    '854': ['843', '910', '252', '912', '762'], // Charleston overlay → Original → Wilmington → Savannah
    '864': ['821', '828', '704', '980', '706'], // Greenville/Upstate → Overlay → W. NC → Charlotte → GA
    '821': ['864', '828', '704', '980', '423'], // Greenville overlay → Original → W. NC → Charlotte
    
    // === WEST VIRGINIA ===
    '304': ['681', '740', '740', '606', '540'], // West Virginia → Overlay → SE OH → E. KY → W. VA
    '681': ['304', '740', '606', '540', '434'], // WV overlay → Original → SE OH → E. KY → W. VA
    
    // === VERMONT & NEW HAMPSHIRE ===
    '802': ['518', '413', '603', '207', '315'], // Vermont → Albany → W. Mass → NH → Maine → Syracuse
    '603': ['978', '351', '207', '617', '857'], // New Hampshire → N. Mass → Maine → Boston
    
    // === MAINE ===
    '207': ['603', '802', '506', '978', '351'], // Maine → NH → VT → New Brunswick → N. Mass
    
    // === HAWAII ===
    '808': ['671', '684', '670', '907', '206'], // Hawaii → Guam → Am. Samoa → Marianas → Alaska → Seattle
    
    // === ALASKA ===
    '907': ['206', '564', '360', '503', '971'], // Alaska → Seattle → SW WA → Portland
    
    // === PUERTO RICO & US TERRITORIES ===
    '787': ['939', '407', '321', '305', '786'], // Puerto Rico → Overlay → Orlando → Miami
    '939': ['787', '407', '321', '305', '786'], // PR overlay → Original → Orlando → Miami
    '671': ['808', '670', '684', '808', '808'], // Guam → Hawaii → Marianas → Am. Samoa
    '670': ['671', '808', '684', '808', '808'], // N. Marianas → Guam → Hawaii
    '684': ['808', '671', '670', '808', '808'], // American Samoa → Hawaii → Guam
    '340': ['787', '939', '305', '786', '954'], // US Virgin Islands → Puerto Rico → Miami
};

// Add ANSI color codes
const colors = {
    red: '\x1b[31m',
    green: '\x1b[32m',
    reset: '\x1b[0m'
};

// Function to configure DID with TwiML App
async function configureDIDWithTwiMLApp(phoneNumber, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to configure DID with TwiML App');
        }
        const orgTwilioClient = await getTwilioClientForOrganization(organization_id);

        // Fetch the org's TwiML App SID
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('twiml_app_sid')
            .eq('id', organization_id)
            .single();

        if (orgError || !orgData || !orgData.twiml_app_sid) {
            console.error(`Error fetching org TwiML App SID for org ${organization_id}:`, orgError || 'Not found');
            throw new Error(`Organization TwiML App SID not found for org ${organization_id}.`);
        }
        const orgTwimlAppSid = orgData.twiml_app_sid;

        // Find the phone number in the organization's Twilio subaccount
        const numbers = await orgTwilioClient.incomingPhoneNumbers.list({
            phoneNumber: phoneNumber,
            limit: 1
        });

        if (numbers.length === 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.warn(`DID ${phoneNumber} not found in Twilio subaccount for org ${organization_id} during TwiML app configuration.`);
            }
            return false;
        }

        // Update the phone number to use the org's TwiML App
        await orgTwilioClient.incomingPhoneNumbers(numbers[0].sid).update({
            voiceApplicationSid: orgTwimlAppSid
        });
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Successfully configured DID ${phoneNumber} for org ${organization_id} with TwiML App ${orgTwimlAppSid}.`);
        }
        return true;
    } catch (error) {
        console.error(`Error configuring DID ${phoneNumber} for org ${organization_id}:`, error.message);
        return false;
    }
}

// Function to verify if an organization owns a DID in their Twilio subaccount
async function verifyTwilioDIDOwnership(phoneNumber, organization_id) {
    if (!organization_id) {
        console.error('verifyTwilioDIDOwnership: organization_id is required.');
        return false;
    }

    // Check cache first for high-speed dialing performance
    const cacheKey = getCacheKey('twilio_ownership', organization_id, phoneNumber);
    const cachedResult = getCacheEntry(twilioOwnershipCache, cacheKey, TWILIO_OWNERSHIP_CACHE_TTL);
    
    if (cachedResult !== null) {
        return cachedResult;
    }

    try {
        const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
        // Debug: print the phone number being checked
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`[verifyTwilioDIDOwnership] Checking DID ownership for org ${organization_id}, phoneNumber: "${phoneNumber}"`);
        }
        // Find the phone number in the organization's Twilio subaccount
        const numbers = await orgTwilioClient.incomingPhoneNumbers.list({
            phoneNumber: phoneNumber,
            limit: 5 // Get up to 5 for debug
        });
        // Debug: print the numbers returned
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`[verifyTwilioDIDOwnership] Numbers returned from Twilio for org ${organization_id}:`, numbers.map(n => n.phoneNumber));
        }
        const isOwned = numbers.length > 0;
        
        // Cache the result for future fast lookups
        setCacheEntry(twilioOwnershipCache, cacheKey, isOwned, TWILIO_OWNERSHIP_CACHE_TTL);
        
        return isOwned;
    } catch (error) {
        console.error(`Error verifying DID ownership for org ${organization_id}, number ${phoneNumber}:`, error.message);
        // If error is due to invalid credentials for the subaccount, this will also return false.
        return false;
    }
}

// Remove initialDIDs array and replace with Supabase query functions
async function getDIDByAreaCode(areaCode, organization_id) {
    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped DID lookup');
    }
    const { data, error } = await supabase
        .from('phone_numbers')
        .select('phone_number')
        .eq('area_code', areaCode)
        .eq('is_active', true)
        .eq('organization_id', organization_id)
        .limit(1);

    if (error) {
        console.error('Error fetching DID from Supabase:', error);
        return null;
    }

    return data && data.length > 0 ? data[0].phone_number : null;
}

// New function to get all DIDs for an area code (for call limit cycling)
async function getAllDIDsByAreaCode(areaCode, organization_id) {
    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped DID lookup');
    }

    // Check cache first for high-speed dialing performance
    const cacheKey = getCacheKey('available_dids', organization_id, areaCode);
    const cachedResult = getCacheEntry(didAvailabilityCache, cacheKey, DID_AVAILABILITY_CACHE_TTL);
    
    if (cachedResult !== null) {
        return cachedResult;
    }

    const { data, error } = await supabase
        .from('phone_numbers')
        .select('phone_number')
        .eq('area_code', areaCode)
        .eq('is_active', true)
        .eq('organization_id', organization_id)
        .order('phone_number');

    if (error) {
        console.error('Error fetching DIDs from Supabase:', error);
        return [];
    }

    const dids = data ? data.map(row => row.phone_number) : [];
    
    // Cache the result for future fast lookups
    setCacheEntry(didAvailabilityCache, cacheKey, dids, DID_AVAILABILITY_CACHE_TTL);
    
    return dids;
}

// Performance caches for high-speed dialing (3 calls/second requirement)
const didRotationCache = new Map();
const twilioOwnershipCache = new Map(); // Cache Twilio ownership verification
const didAvailabilityCache = new Map(); // Cache available DIDs per area code
const callLimitCache = new Map(); // Cache call limit checks

const DID_ROTATION_RESET_INTERVAL = 60 * 60 * 1000; // Reset rotation every hour
const TWILIO_OWNERSHIP_CACHE_TTL = 60 * 60 * 1000; // Cache Twilio ownership for 1 hour
const DID_AVAILABILITY_CACHE_TTL = 5 * 60 * 1000; // Cache available DIDs for 5 minutes
const CALL_LIMIT_CACHE_TTL = 30 * 1000; // Cache call limits for 30 seconds

// Performance cache helper functions
function getCacheKey(prefix, organization_id, ...args) {
    return `${prefix}:${organization_id}:${args.join(':')}`;
}

function isValidCacheEntry(entry, ttl) {
    return entry && (Date.now() - entry.timestamp) < ttl;
}

function setCacheEntry(cache, key, value, ttl = null) {
    cache.set(key, {
        value,
        timestamp: Date.now(),
        ttl: ttl || 0
    });
}

function getCacheEntry(cache, key, ttl) {
    const entry = cache.get(key);
    if (isValidCacheEntry(entry, ttl)) {
        return entry.value;
    }
    return null;
}

// Cache invalidation functions for manual cache management
function clearTwilioOwnershipCache(organization_id = null, phoneNumber = null) {
    if (organization_id && phoneNumber) {
        // Clear specific entry
        const cacheKey = getCacheKey('twilio_ownership', organization_id, phoneNumber);
        twilioOwnershipCache.delete(cacheKey);
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared Twilio ownership cache for org ${organization_id}, phone ${phoneNumber}`);
        }
    } else if (organization_id) {
        // Clear all entries for organization
        for (const [key] of twilioOwnershipCache) {
            if (key.startsWith(`twilio_ownership:${organization_id}:`)) {
                twilioOwnershipCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared all Twilio ownership cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        twilioOwnershipCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire Twilio ownership cache');
        }
    }
}

function clearDIDAvailabilityCache(organization_id = null, areaCode = null) {
    if (organization_id && areaCode) {
        // Clear specific entry
        const cacheKey = getCacheKey('available_dids', organization_id, areaCode);
        didAvailabilityCache.delete(cacheKey);
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared DID availability cache for org ${organization_id}, area code ${areaCode}`);
        }
    } else if (organization_id) {
        // Clear all entries for organization
        for (const [key] of didAvailabilityCache) {
            if (key.startsWith(`available_dids:${organization_id}:`)) {
                didAvailabilityCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared all DID availability cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        didAvailabilityCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire DID availability cache');
        }
    }
}

function clearCallLimitCache(organization_id = null) {
    if (organization_id) {
        // Clear all entries for organization
        for (const [key] of callLimitCache) {
            if (key.startsWith(`call_count:${organization_id}:`)) {
                callLimitCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared all call limit cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        callLimitCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire call limit cache');
        }
    }
}

// Helper function to clear negative area code cache
function clearNegativeAreaCodeCache(organization_id = null) {
    if (organization_id) {
        // Clear all entries for organization
        for (const [key] of negativeAreaCodeCache) {
            if (key.endsWith(`:${organization_id}`)) {
                negativeAreaCodeCache.delete(key);
            }
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Cleared negative area code cache for org ${organization_id}`);
        }
    } else {
        // Clear entire cache
        negativeAreaCodeCache.clear();
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('Cleared entire negative area code cache');
        }
    }
}

function clearAllDIDCaches(organization_id = null) {
    clearTwilioOwnershipCache(organization_id);
    clearDIDAvailabilityCache(organization_id);
    clearCallLimitCache(organization_id);
    clearNegativeAreaCodeCache(organization_id); // Also clear negative cache!
    if (!DISABLE_DID_LOOKUP_LOGS) {
        console.log(`Cleared all DID caches${organization_id ? ` for org ${organization_id}` : ''}`);
    }
}

// Performance monitoring function
function getDIDCacheStats() {
    return {
        twilioOwnershipCache: {
            size: twilioOwnershipCache.size,
            entries: Array.from(twilioOwnershipCache.keys())
        },
        didAvailabilityCache: {
            size: didAvailabilityCache.size,
            entries: Array.from(didAvailabilityCache.keys())
        },
        callLimitCache: {
            size: callLimitCache.size,
            entries: Array.from(callLimitCache.keys())
        },
        negativeAreaCodeCache: {
            size: negativeAreaCodeCache.size,
            entries: Array.from(negativeAreaCodeCache.keys())
        }
    };
}

// Debug function to get rotation state for monitoring
export function getDIDRotationState(areaCode, organization_id) {
    const rotationKey = `${areaCode}:${organization_id}`;
    const state = didRotationCache.get(rotationKey);
    if (!state) return null;
    
    return {
        lastUsedIndex: state.lastUsedIndex,
        availableDIDs: state.availableDIDs,
        usageCount: Object.fromEntries(state.usageCount),
        lastUsedTimes: Object.fromEntries(state.lastUsedTimes || new Map()),
        lastReset: new Date(state.lastReset).toISOString()
    };
}

// Debug function to reset rotation state (for testing)
export function resetDIDRotationState(areaCode, organization_id) {
    const rotationKey = `${areaCode}:${organization_id}`;
    didRotationCache.delete(rotationKey);
    if (!DISABLE_DID_LOOKUP_LOGS) {
        console.log(`Reset DID rotation state for area code ${areaCode}, org ${organization_id}`);
    }
}

// HIGH-PERFORMANCE: Function to find an available DID with optimized caching and bulk operations
async function getAvailableDIDByAreaCode(areaCode, organization_id, suppressLogs = false) {
    const startTime = Date.now();
    
    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped DID lookup');
    }

    try {
        // Try high-performance DID selection first using the optimized service
        const optimalResult = await didCallLimitService.selectOptimalDIDForAreaCode(organization_id, areaCode);
        
        if (optimalResult) {
            const duration = Date.now() - startTime;
            // Only log DID selection if both suppressLogs is false AND DISABLE_DID_LOOKUP_LOGS is false
            if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) {
                CampaignLogger.logDIDSelection(
                    `⚡ Fast DID selected: ${optimalResult.didNumber} for area ${areaCode} (${duration}ms, ${optimalResult.isMatchingAreaCode ? 'exact match' : 'fallback'})`
                );
            }
            
            // Update rotation tracking for consistency
            updateRotationState(areaCode, organization_id, optimalResult.didNumber);
            
            return optimalResult.didNumber;
        }

        // Fallback to original logic with optimizations
        return await getAvailableDIDByAreaCodeFallback(areaCode, organization_id, suppressLogs);
        
    } catch (error) {
        const duration = Date.now() - startTime;
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.error(`High-performance DID selection failed (${duration}ms), using fallback: ${error.message}`);
        
        // Fallback to original logic
        return await getAvailableDIDByAreaCodeFallback(areaCode, organization_id, suppressLogs);
    }
}

// Optimized fallback function (refactored original logic with performance improvements)
async function getAvailableDIDByAreaCodeFallback(areaCode, organization_id, suppressLogs = false) {
    const startTime = Date.now();
    
    const allDIDs = await getAllDIDsByAreaCode(areaCode, organization_id);
    if (!allDIDs || allDIDs.length === 0) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`No DIDs found for area code ${areaCode} in organization ${organization_id}`);
        return null;
    }

    if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`Found ${allDIDs.length} DID(s) for area code ${areaCode}: ${allDIDs.join(', ')}`);

    // Get rotation state for this area code + organization
    const rotationKey = `${areaCode}:${organization_id}`;
    let rotationState = didRotationCache.get(rotationKey);
    
    // Initialize or reset rotation state if needed
    if (!rotationState || (Date.now() - rotationState.lastReset) > DID_ROTATION_RESET_INTERVAL) {
        rotationState = {
            lastUsedIndex: -1,
            usageCount: new Map(),
            lastUsedTimes: new Map(),
            lastReset: Date.now(),
            availableDIDs: [...allDIDs]
        };
        didRotationCache.set(rotationKey, rotationState);
    }

    // HIGH-PERFORMANCE: Use bulk operations instead of sequential checks
    let availableDIDs = [];
    let didCallCounts = new Map();

    try {
        // Bulk check availability using optimized service
        const bulkResults = await didCallLimitService.bulkCheckDIDsAvailability(allDIDs, organization_id);
        
        // Process bulk results
        const availableSet = new Set(bulkResults.map(r => r.did_number));
        
        // Parallel verification of Twilio ownership for available DIDs only
        const verificationPromises = allDIDs
            .filter(did => availableSet.has(did))
            .map(async (did) => {
                try {
                    const isOwned = await verifyTwilioDIDOwnership(did, organization_id);
                    return { did, isOwned };
                } catch (error) {
                    if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.warn(`Verification failed for ${did}: ${error.message}`);
                    return { did, isOwned: false };
                }
            });

        const verificationResults = await Promise.all(verificationPromises);
        
        // Build final available DIDs list with call counts
        for (const { did, isOwned } of verificationResults) {
            if (isOwned) {
                const bulkResult = bulkResults.find(r => r.did_number === did);
                if (bulkResult) {
                    didCallCounts.set(did, bulkResult.current_calls || 0);
                    availableDIDs.push(did);
                }
            }
        }
        
    } catch (bulkError) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.warn(`Bulk operations failed, using sequential fallback: ${bulkError.message}`);
        
        // Fallback to sequential processing
        for (const did of allDIDs) {
            try {
                if (await verifyTwilioDIDOwnership(did, organization_id)) {
                    if (!didCallLimitTablesExist || await canDIDMakeCall(did, organization_id, true)) {
                        const callCount = await getCurrentDIDCallCount(did, organization_id);
                        didCallCounts.set(did, callCount);
                        availableDIDs.push(did);
                    }
                }
            } catch (error) {
                if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.error(`Error checking DID ${did}: ${error.message}`);
                continue;
            }
        }
    }

    if (availableDIDs.length === 0) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`No available DIDs found for area code ${areaCode} - all ${allDIDs.length} DID(s) have reached daily limits or are not in Twilio`);
        return null;
    }

    // Sort available DIDs by call count (ascending) to prefer least used DIDs
    availableDIDs.sort((a, b) => {
        const countA = didCallCounts.get(a) || 0;
        const countB = didCallCounts.get(b) || 0;
        return countA - countB;
    });

    // Update rotation state with current available DIDs
    rotationState.availableDIDs = [...availableDIDs];

    // Implement high-performance round-robin rotation
    let selectedDID;
    let rotationIndex;

    if (availableDIDs.length === 1) {
        selectedDID = availableDIDs[0];
        rotationIndex = 0;
    } else {
        // Multiple DIDs available - use optimized round-robin with load balancing
        const currentTime = Date.now();
        
        // Get the next DID in rotation
        let nextIndex = (rotationState.lastUsedIndex + 1) % availableDIDs.length;
        let candidateDID = availableDIDs[nextIndex];
        
        // Check if we used this DID very recently (within last 30 seconds) and have alternatives
        const lastUsedTime = rotationState.lastUsedTimes?.get(candidateDID) || 0;
        const timeSinceLastUse = currentTime - lastUsedTime;
        const MIN_REUSE_INTERVAL = 30 * 1000; // 30 seconds minimum between reusing same DID
        
        if (timeSinceLastUse < MIN_REUSE_INTERVAL && availableDIDs.length > 1) {
            // Find next available DID that hasn't been used recently
            let attempts = 0;
            while (attempts < availableDIDs.length) {
                nextIndex = (nextIndex + 1) % availableDIDs.length;
                candidateDID = availableDIDs[nextIndex];
                const candidateLastUsed = rotationState.lastUsedTimes?.get(candidateDID) || 0;
                if ((currentTime - candidateLastUsed) >= MIN_REUSE_INTERVAL) {
                    break;
                }
                attempts++;
            }
        }
        
        selectedDID = candidateDID;
        rotationIndex = nextIndex;
    }

    // Update rotation state efficiently
    rotationState.lastUsedIndex = rotationIndex;
    if (!rotationState.lastUsedTimes) {
        rotationState.lastUsedTimes = new Map();
    }
    rotationState.lastUsedTimes.set(selectedDID, Date.now());

    // Update usage count for analytics
    const currentUsage = rotationState.usageCount.get(selectedDID) || 0;
    rotationState.usageCount.set(selectedDID, currentUsage + 1);

    // Save updated rotation state
    didRotationCache.set(rotationKey, rotationState);

    const callCount = didCallCounts.get(selectedDID) || 0;
    const duration = Date.now() - startTime;

    if (!suppressLogs) {
        CampaignLogger.logDIDSelection(
            `Selected DID ${selectedDID} for area code ${areaCode} (${callCount} calls today, ${availableDIDs.length} available, rotation index: ${rotationIndex}, ${duration}ms)`
        );
    }

    return selectedDID;
}

// HIGH-PERFORMANCE: Helper function to update rotation state efficiently
function updateRotationState(areaCode, organization_id, selectedDID) {
    const rotationKey = `${areaCode}:${organization_id}`;
    let rotationState = didRotationCache.get(rotationKey);
    
    if (!rotationState) {
        rotationState = {
            lastUsedIndex: 0,
            usageCount: new Map(),
            lastUsedTimes: new Map(),
            lastReset: Date.now(),
            availableDIDs: [selectedDID]
        };
    }
    
    // Update last used time and usage count
    rotationState.lastUsedTimes.set(selectedDID, Date.now());
    const currentUsage = rotationState.usageCount.get(selectedDID) || 0;
    rotationState.usageCount.set(selectedDID, currentUsage + 1);
    
    // Update index if this DID is in the available list
    const index = rotationState.availableDIDs.indexOf(selectedDID);
    if (index !== -1) {
        rotationState.lastUsedIndex = index;
    }
    
    didRotationCache.set(rotationKey, rotationState);
}

// HIGH-PERFORMANCE: Batch Twilio ownership verification
async function batchVerifyTwilioDIDOwnership(didNumbers, organization_id) {
    try {
        // Check cache first for all DIDs
        const cacheResults = new Map();
        const uncachedDIDs = [];
        
        for (const did of didNumbers) {
            const cacheKey = getCacheKey('twilio_ownership', organization_id, did);
            const cachedResult = getCacheEntry(twilioOwnershipCache, cacheKey, TWILIO_OWNERSHIP_CACHE_TTL);
            
            if (cachedResult !== null) {
                cacheResults.set(did, cachedResult);
            } else {
                uncachedDIDs.push(did);
            }
        }
        
        // If all are cached, return immediately
        if (uncachedDIDs.length === 0) {
            return cacheResults;
        }
        
        // Batch verify uncached DIDs with Twilio
        const verificationPromises = uncachedDIDs.map(async (did) => {
            try {
                const isOwned = await verifyTwilioDIDOwnership(did, organization_id);
                const cacheKey = getCacheKey('twilio_ownership', organization_id, did);
                setCacheEntry(twilioOwnershipCache, cacheKey, isOwned, TWILIO_OWNERSHIP_CACHE_TTL);
                return { did, isOwned };
            } catch (error) {
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.warn(`Twilio verification failed for ${did}: ${error.message}`);
                }
                return { did, isOwned: false };
            }
        });
        
        const verificationResults = await Promise.all(verificationPromises);
        
        // Combine cached and verified results
        const finalResults = new Map(cacheResults);
        for (const { did, isOwned } of verificationResults) {
            finalResults.set(did, isOwned);
        }
        
        return finalResults;
        
    } catch (error) {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.error('Batch Twilio verification failed:', error);
        }
        // Fallback to individual verification
        const results = new Map();
        for (const did of didNumbers) {
            try {
                const isOwned = await verifyTwilioDIDOwnership(did, organization_id);
                results.set(did, isOwned);
            } catch (err) {
                results.set(did, false);
            }
        }
        return results;
    }
}

// Helper function to get current call count for a DID
async function getCurrentDIDCallCount(didNumber, organization_id) {
    // Check cache first for high-speed dialing performance
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = getCacheKey('call_count', organization_id, didNumber, today);
    const cachedResult = getCacheEntry(callLimitCache, cacheKey, CALL_LIMIT_CACHE_TTL);
    
    if (cachedResult !== null) {
        return cachedResult;
    }

    try {
        if (!didCallLimitTablesExist) {
            setCacheEntry(callLimitCache, cacheKey, 0, CALL_LIMIT_CACHE_TTL);
            return 0;
        }

        // Get phone number ID
        const { data: phoneData, error: phoneError } = await supabase
            .from('phone_numbers')
            .select('id')
            .eq('phone_number', didNumber)
            .eq('organization_id', organization_id)
            .single();

        if (phoneError || !phoneData) {
            setCacheEntry(callLimitCache, cacheKey, 0, CALL_LIMIT_CACHE_TTL);
            return 0;
        }

        // Get current call count
        const { data: countData, error: countError } = await supabase
            .from('did_daily_call_tracking')
            .select('call_count')
            .eq('organization_id', organization_id)
            .eq('phone_number_id', phoneData.id)
            .eq('date', today)
            .single();

        const callCount = countError ? 0 : (countData?.call_count || 0);
        
        // Cache the result
        setCacheEntry(callLimitCache, cacheKey, callCount, CALL_LIMIT_CACHE_TTL);
        
        return callCount;
    } catch (error) {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.error(`Error getting call count for DID ${didNumber}:`, error);
        }
        return 0;
    }
}

// Function to get any active DID for a given organization
async function getAnyActiveDIDForOrg(organization_id) {
    if (!organization_id) {
        console.error(`${colors.red}Error: getAnyActiveDIDForOrg called without organization_id.${colors.reset}`);
        return null;
    }
    try {
        const { data, error } = await supabase
            .from('phone_numbers')
            .select('phone_number')
            .eq('organization_id', organization_id)
            .eq('is_active', true)
            .limit(1); // Get any one active DID

        if (error) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.error(`${colors.red}Error fetching any active DID for org ${organization_id} from Supabase: ${error.message}${colors.reset}`);
            }
            return null;
        }

        return data && data.length > 0 ? data[0].phone_number : null;
    } catch (e) {
        console.error(`${colors.red}Unexpected error in getAnyActiveDIDForOrg for org ${organization_id}: ${e.message}${colors.reset}`);
        return null;
    }
}

// Get ALL active DIDs for an organization (for fallback iteration)
async function getAllActiveDIDsForOrg(organization_id) {
    if (!organization_id) {
        console.error(`${colors.red}Error: getAllActiveDIDsForOrg called without organization_id.${colors.reset}`);
        return [];
    }
    try {
        const { data, error } = await supabase
            .from('phone_numbers')
            .select('phone_number')
            .eq('organization_id', organization_id)
            .eq('is_active', true)
            .order('last_used_at', { ascending: true, nullsFirst: true }); // Prioritize least recently used

        if (error) {
            console.error(`${colors.red}Error fetching all active DIDs for org ${organization_id} from Supabase: ${error.message}${colors.reset}`);
            return [];
        }

        return data ? data.map(d => d.phone_number) : [];
    } catch (e) {
        console.error(`${colors.red}Unexpected error in getAllActiveDIDsForOrg for org ${organization_id}: ${e.message}${colors.reset}`);
        return [];
    }
}

// Initialize DID call limit service
const didCallLimitService = new DIDCallLimitService(supabase);

// Check if DID call limit tables exist
let didCallLimitTablesExist = false;
async function checkDIDCallLimitTables() {
    try {
        const { data, error } = await supabase
            .from('did_daily_call_tracking')
            .select('id')
            .limit(1);
        
        didCallLimitTablesExist = !error;
        if (!didCallLimitTablesExist) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log('DID call limit tables not found, call limits disabled until migrations are run');
            }
        }
    } catch (e) {
        didCallLimitTablesExist = false;
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('DID call limit tables not found, call limits disabled until migrations are run');
        }
    }
}

// Initialize the check
checkDIDCallLimitTables();

// Cache for DID phone number IDs to reduce database lookups
const didPhoneIdCache = new Map();
const CACHE_EXPIRY = 5 * 60 * 1000; // 5 minutes

// Helper function to check if a DID can make calls (under daily limit)
async function canDIDMakeCall(didNumber, organization_id, suppressLogs = false) {
    try {
        // If call limit tables don't exist, allow all calls
        if (!didCallLimitTablesExist) {
            return true;
        }

        // Check cache first for phone number ID
        const cacheKey = `${didNumber}:${organization_id}`;
        const cached = didPhoneIdCache.get(cacheKey);
        let phoneData;

        if (cached && (Date.now() - cached.timestamp) < CACHE_EXPIRY) {
            phoneData = cached.data;
        } else {
            // Get phone number ID for the DID
            const { data, error } = await supabase
                .from('phone_numbers')
                .select('id')
                .eq('phone_number', didNumber)
                .eq('organization_id', organization_id)
                .single();

            if (error || !data) {
                if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.log(`Could not find phone number ID for DID ${didNumber} in organization ${organization_id}`);
                return true; // Allow call if we can't check (fail open)
            }

            phoneData = data;
            // Cache the result
            didPhoneIdCache.set(cacheKey, {
                data: phoneData,
                timestamp: Date.now()
            });
        }

        const canMakeCall = await didCallLimitService.canDIDMakeCall(organization_id, phoneData.id);
        if (!suppressLogs && !canMakeCall && !DISABLE_DID_LOOKUP_LOGS) {
            console.log(`DID ${didNumber} has reached daily call limit, skipping`);
        }
        return canMakeCall;
    } catch (error) {
        if (!suppressLogs && !DISABLE_DID_LOOKUP_LOGS) console.error(`Error checking DID call limit for ${didNumber}:`, error);
        return true; // Allow call on error (fail open)
    }
}

// Function to get a matching DID for a given phone number
async function getMatchingDID(toNumber, organization_id, suppressLogs = false) {
    // suppressLogs is not actively used but kept for signature compatibility
    try {
        if (!organization_id) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.error(`${colors.red}Error: getMatchingDID called without organization_id. Cannot perform organization-scoped DID lookup.${colors.reset}`);
            }
            return null;
        }

        const normalizedToNumber = toNumber.replace(/\D/g, '');
        const targetAreaCode = normalizedToNumber.startsWith('1') ?
            normalizedToNumber.substring(1, 4) :
            normalizedToNumber.substring(0, 3);

        // CHECK NEGATIVE CACHE FIRST - avoid repeated lookups for area codes we know have no DIDs
        if (isAreaCodeCached(targetAreaCode, organization_id)) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`⚡ CACHE HIT: Area code ${targetAreaCode} has no available DIDs for org ${organization_id} (cached result)`);
            }
            return null; // Return immediately from cache
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`\n${colors.green}=== Local Presence DID Lookup ===${colors.reset}`);
            console.log(`Attempting to find DID for: ${toNumber} (Area Code: ${targetAreaCode}) for Organization ID: ${organization_id}`);
        }

        let didToReturn = null;
        let didSource = ""; // For logging how the DID was found
        const attemptedAreaCodes = [targetAreaCode]; // Track attempted area codes for negative caching

        // 1. Special handling for area code '586' (if applicable, or other specific DIDs)
        if (targetAreaCode === '586') {
            if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Special handling for area code 586, Org ID: ${organization_id}.`);
            const preferredDID = await getAvailableDIDByAreaCode('586', organization_id, suppressLogs);
            if (preferredDID) {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Using available DID for area code 586: ${preferredDID}`);
                didToReturn = preferredDID;
                didSource = "preferred 586";
            } else {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No available DIDs found for area code 586 (all may have reached daily limits).`);
            }
        }

        // 2. Standard area code matching (now cycles through multiple DIDs)
        if (!didToReturn) {
            if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Looking for available DID matching area code ${targetAreaCode} for Org ID: ${organization_id}.`);
            const areaMatchDID = await getAvailableDIDByAreaCode(targetAreaCode, organization_id, suppressLogs);
            if (areaMatchDID) {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Using available DID matching area code ${targetAreaCode}: ${areaMatchDID}`);
                didToReturn = areaMatchDID;
                didSource = `area code match (${targetAreaCode})`;
            } else {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No available DIDs found for area code ${targetAreaCode} (all may have reached daily limits).`);
            }
        }

        // 3. COMPREHENSIVE MULTI-TIER FALLBACK SYSTEM
        // Try all 5 fallback tiers from the comprehensive geographic fallback map
        if (!didToReturn) {
            const fallbackTiers = areaCodeFallbackMap[targetAreaCode];
            if (fallbackTiers && Array.isArray(fallbackTiers)) {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`Trying ${fallbackTiers.length} fallback tiers for area code ${targetAreaCode}`);
                
                for (let i = 0; i < fallbackTiers.length; i++) {
                    const fallbackAreaCode = fallbackTiers[i];
                    attemptedAreaCodes.push(fallbackAreaCode); // Track for negative caching
                    if (!DISABLE_DID_LOOKUP_LOGS) console.log(`  Tier ${i + 1}: Checking fallback area code ${fallbackAreaCode} for Org ID: ${organization_id}`);
                    
                    const fallbackDID = await getAvailableDIDByAreaCode(fallbackAreaCode, organization_id, suppressLogs);
                    if (fallbackDID) {
                        if (!DISABLE_DID_LOOKUP_LOGS) console.log(`  ✅ SUCCESS! Using fallback DID ${fallbackDID} (Tier ${i + 1}: ${targetAreaCode} -> ${fallbackAreaCode})`);
                        didToReturn = fallbackDID;
                        didSource = `fallback tier ${i + 1} (${fallbackAreaCode} for ${targetAreaCode})`;
                        break; // Stop once we find a DID
                    } else {
                        if (!DISABLE_DID_LOOKUP_LOGS) console.log(`  ❌ No available DIDs found for fallback area code ${fallbackAreaCode}`);
                    }
                }
                
                if (!didToReturn && !DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`All ${fallbackTiers.length} fallback tiers exhausted for area code ${targetAreaCode}`);
                }
            } else {
                if (!DISABLE_DID_LOOKUP_LOGS) console.log(`No fallback mapping defined for area code ${targetAreaCode}`);
            }
        }

        // 4. Fallback: Any active DID for the organization (try ALL DIDs, not just one)
        if (!didToReturn) {
            console.log(`[DID_DEBUG] No specific area code match. Attempting to find any active DID for Org ID: ${organization_id}.`);
            
            // Get ALL active DIDs for the organization and try each one
            const allOrgDIDs = await getAllActiveDIDsForOrg(organization_id);
            console.log(`[DID_DEBUG] getAllActiveDIDsForOrg found ${allOrgDIDs?.length || 0} DIDs`);
            
            if (allOrgDIDs && allOrgDIDs.length > 0) {
                for (const candidateDID of allOrgDIDs) {
                    console.log(`[DID_DEBUG] Trying DID ${candidateDID}...`);
                    
                    // Check Twilio ownership
                    const twilioOwned = await verifyTwilioDIDOwnership(candidateDID, organization_id);
                    if (!twilioOwned) {
                        console.log(`[DID_DEBUG] ❌ DID ${candidateDID} not owned in Twilio, trying next...`);
                        continue;
                    }
                    
                    // Check call limit
                    const canMakeCall = !didCallLimitTablesExist || await canDIDMakeCall(candidateDID, organization_id, true);
                    if (!canMakeCall) {
                        console.log(`[DID_DEBUG] ❌ DID ${candidateDID} has reached daily call limit, trying next...`);
                        continue;
                    }
                    
                    // Found a valid DID!
                    console.log(`[DID_DEBUG] ✅ Using active DID for organization ${organization_id}: ${candidateDID}`);
                    didToReturn = candidateDID;
                    didSource = "any active org DID (fallback)";
                    break;
                }
                
                if (!didToReturn) {
                    console.log(`[DID_DEBUG] ❌ Tried all ${allOrgDIDs.length} DIDs but none passed all checks`);
                }
            } else {
                console.log(`[DID_DEBUG] ❌ No active DIDs found for organization ${organization_id} as a last resort.`);
            }
        }

        // If a DID was found, update tracking and return it
        if (didToReturn) {
            try {
                // Update last_used_at timestamp (fast operation)
                const updatePromise = supabase
                    .from('phone_numbers')
                    .update({ last_used_at: new Date().toISOString() })
                    .eq('phone_number', didToReturn)
                    .eq('organization_id', organization_id);

                // Increment the daily call count for this DID (only if call limit tables exist)
                let incrementPromise = null;
                if (didCallLimitTablesExist) {
                    // Get phone ID from cache if available
                    const cacheKey = `${didToReturn}:${organization_id}`;
                    const cached = didPhoneIdCache.get(cacheKey);
                    
                    if (cached && (Date.now() - cached.timestamp) < CACHE_EXPIRY) {
                        // Use cached phone ID for faster increment
                        incrementPromise = didCallLimitService.incrementDIDCallCount(
                            organization_id,
                            cached.data.id,
                            didToReturn
                        );
                    } else {
                        // Need to fetch phone ID first
                        incrementPromise = supabase
                            .from('phone_numbers')
                            .select('id')
                            .eq('phone_number', didToReturn)
                            .eq('organization_id', organization_id)
                            .single()
                            .then(({ data: phoneData, error }) => {
                                if (error || !phoneData) {
                                    throw new Error(`Could not find phone ID for ${didToReturn}`);
                                }
                                
                                // Cache the phone ID for future use
                                didPhoneIdCache.set(cacheKey, {
                                    data: phoneData,
                                    timestamp: Date.now()
                                });
                                
                                return didCallLimitService.incrementDIDCallCount(
                                    organization_id,
                                    phoneData.id,
                                    didToReturn
                                );
                            });
                    }
                }

                // Execute both operations in parallel but wait for completion
                const promises = [updatePromise];
                if (incrementPromise) {
                    promises.push(incrementPromise);
                }

                await Promise.all(promises);

                if (!DISABLE_DID_LOOKUP_LOGS) {
                    CampaignLogger.logDIDSelection(didToReturn, organization_id, didSource);
                }
                return didToReturn;
            } catch (trackingError) {
                console.error(`Error updating DID tracking for ${didToReturn}, but returning DID anyway: ${trackingError.message}`);
                // Still return the DID even if tracking fails
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    CampaignLogger.logDIDSelection(didToReturn, organization_id, `${didSource} (tracking failed)`);
                }
                return didToReturn;
            }
        }
 
        // 5. If no DIDs are available at all for the organization after all checks
        if (!didToReturn) {
            // ADD TO NEGATIVE CACHE to avoid repeated lookups for this area code
            cacheNoAvailableDIDs(targetAreaCode, organization_id, attemptedAreaCodes);
            
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.warn(`❌ No suitable DID found for organization ${organization_id} for number ${toNumber} (area code ${targetAreaCode}) after all checks. Returning null.`);
                console.warn(`   Attempted area codes: ${attemptedAreaCodes.join(', ')}`);
            }
            return null; // Explicitly return null if no DID is found after all strategies
        }
        // This part should not be reached if didToReturn is null due to the check above.
        // The existing logic for returning didToReturn if found (and updating last_used_at) is correct.
        // The final 'return null' below is if an unhandled error occurs.

    } catch (error) {
        console.error(`Critical error in getMatchingDID for Org ID ${organization_id}, ToNumber ${toNumber}: ${error.message}`);
        return null; // Return null on any unhandled exception
    }
}

// FAST PRE-VALIDATION FUNCTION for autodialer queue filtering
// Quickly checks if a phone number has a suitable DID without doing full lookup
// Returns true if we can call this number, false otherwise
async function canCallPhoneNumber(phoneNumber, organization_id) {
    try {
        if (!phoneNumber || !organization_id) return false;
        
        const normalizedNumber = phoneNumber.replace(/\D/g, '');
        const areaCode = normalizedNumber.startsWith('1') ?
            normalizedNumber.substring(1, 4) :
            normalizedNumber.substring(0, 3);
        
        // Check negative cache first - instant rejection
        if (isAreaCodeCached(areaCode, organization_id)) {
            return false; // We know this area code has no DIDs
        }
        
        // Quick check: Do we have DIDs for this area code or any of its fallbacks?
        // Check primary area code
        const primaryDID = await getAvailableDIDByAreaCode(areaCode, organization_id, true);
        if (primaryDID) return true;
        
        // Check fallback tiers (only first 2 tiers for speed)
        const fallbackTiers = areaCodeFallbackMap[areaCode];
        if (fallbackTiers && Array.isArray(fallbackTiers)) {
            // Only check first 2 fallback tiers for pre-validation (faster)
            for (let i = 0; i < Math.min(2, fallbackTiers.length); i++) {
                const fallbackDID = await getAvailableDIDByAreaCode(fallbackTiers[i], organization_id, true);
                if (fallbackDID) return true;
            }
        }
        
        // If primary + first 2 fallbacks fail, likely no DID available
        // Don't cache here - let full getMatchingDID do comprehensive check
        return false;
        
    } catch (error) {
        console.error(`Error in canCallPhoneNumber for ${phoneNumber}:`, error);
        return true; // Fail open - allow through to full validation
    }
}

// Function to add a new DID
async function addDID(phoneNumber, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to add a DID');
        }
        const normalizedNumber = phoneNumber.replace(/\D/g, '');
        const formattedNumber = `+1${normalizedNumber}`;
        const areaCode = normalizedNumber.substring(0, 3);

        const { error } = await supabase
            .from('phone_numbers')
            .insert({
                phone_number: formattedNumber,
                area_code: areaCode,
                is_active: true,
                created_at: new Date().toISOString(),
                organization_id
            });

        if (error) {
            console.error('Error adding DID:', error);
            throw error;
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('DID added successfully:', formattedNumber, 'for org:', organization_id);
        }
        return { success: true, phoneNumber: formattedNumber, organization_id };
    } catch (error) {
        console.error('Failed to add DID:', error);
        throw error;
    }
}

// Function to remove a DID (soft delete by setting is_active to false)
async function removeDID(phoneNumber, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to remove a DID');
        }
        const normalizedNumber = phoneNumber.replace(/\D/g, '');
        const formattedNumber = `+1${normalizedNumber}`;

        const { error } = await supabase
            .from('phone_numbers')
            .update({ is_active: false })
            .eq('phone_number', formattedNumber)
            .eq('organization_id', organization_id);

        if (error) {
            console.error('Error removing DID:', error);
            throw error;
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('DID removed successfully:', formattedNumber, 'for org:', organization_id);
        }
        return { success: true, phoneNumber: formattedNumber, organization_id };
    } catch (error) {
        console.error('Failed to remove DID:', error);
        throw error;
    }
}

// Function to list all active DIDs
async function listActiveDIDs(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to list DIDs');
        }
        const { data, error } = await supabase
            .from('phone_numbers')
            .select('*')
            .eq('is_active', true)
            .eq('organization_id', organization_id)
            .order('area_code', { ascending: true });

        if (error) {
            console.error('Error listing DIDs:', error);
            throw error;
        }

        return data;
    } catch (error) {
        console.error('Failed to list DIDs:', error);
        throw error;
    }
}

// Function to check DID coverage
async function checkDIDCoverage(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to check DID coverage');
        }
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`\n=== Local Presence Coverage Report for Org: ${organization_id} ===`);
        }

        // Get all required area codes for this specific organization
        const { data: requiredCodes, error: requiredError } = await supabase
            .from('required_area_codes')
            .select('*')
            .eq('organization_id', organization_id) // Filter by organization_id
            .order('state');

        if (requiredError) {
            console.error(`Error fetching required area codes for org ${organization_id}:`, requiredError);
            // Depending on desired behavior, might return empty/error or continue if some DIDs exist
            return { missingCoverage: [], fallbackCoverage: [], fullCoverage: [], totalRequired: 0 };
        }
        if (!requiredCodes || requiredCodes.length === 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.warn(`No required area codes found for organization ${organization_id}. Coverage check might be incomplete.`);
            }
            // Continue to check DIDs against an empty requirement list, or return specific status
        }


        // Get all active DIDs for this specific org
        const { data: activeDIDs, error: didsError } = await supabase
            .from('phone_numbers')
            .select('area_code') // Only need area_code for coverage check
            .eq('is_active', true)
            .eq('organization_id', organization_id); // Filter by organization_id

        if (didsError) {
            console.error(`Error fetching active DIDs for org ${organization_id}:`, didsError);
            return { missingCoverage: requiredCodes || [], fallbackCoverage: [], fullCoverage: [], totalRequired: requiredCodes?.length || 0 };
        }

        // Create a map of available area codes
        const availableAreaCodes = new Set(activeDIDs.map(did => did.area_code));
        
        // Track missing coverage
        const missingCoverage = [];
        const fallbackCoverage = [];
        const fullCoverage = [];

        // Check each required area code
        for (const required of requiredCodes) {
            const hasDirectDID = availableAreaCodes.has(required.area_code);
            const hasFallbackDID = required.fallback_area_code && availableAreaCodes.has(required.fallback_area_code);

            if (!hasDirectDID && !hasFallbackDID) {
                missingCoverage.push(required);
            } else if (!hasDirectDID && hasFallbackDID) {
                fallbackCoverage.push(required);
            } else {
                fullCoverage.push(required);
            }
        }

        // Print results
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('\n🟢 Full Coverage:', fullCoverage.length);
            fullCoverage.forEach(code => {
                console.log(`  ${code.area_code} (${code.state}) - Org: ${organization_id}`);
            });

            console.log('\n🟡 Fallback Coverage:', fallbackCoverage.length);
            fallbackCoverage.forEach(code => {
                console.log(`  ${code.area_code} (${code.state}) -> ${code.fallback_area_code} - Org: ${organization_id}`);
            });

            console.log('\n🔴 Missing Coverage:', missingCoverage.length);
            missingCoverage.forEach(code => {
                console.log(`  ${code.area_code} (${code.state}) - Org: ${organization_id}`);
            });

            console.log(`\n=== Coverage Summary for Org: ${organization_id} ===`);
            console.log(`Total Required: ${requiredCodes.length}`);
            console.log(`Full Coverage: ${fullCoverage.length}`);
            console.log(`Fallback Coverage: ${fallbackCoverage.length}`);
            console.log(`Missing Coverage: ${missingCoverage.length}`);
            console.log('========================\n');
        }

        return {
            missingCoverage,
            fallbackCoverage,
            fullCoverage,
            totalRequired: requiredCodes.length
        };
    } catch (error) {
        console.error('Error checking DID coverage:', error);
        throw error;
    }
}

// Function to purchase a new DID for a given area code
async function purchaseNewDID(areaCode, organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required to purchase a DID');
        }
        const orgTwilioClient = await getTwilioClientForOrganization(organization_id);
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`\n=== Attempting to purchase DID for area code ${areaCode} for org ${organization_id} using subaccount ===`);
        }

        // Fetch the org's TwiML App SID and billing model
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('twiml_app_sid, billing_model') // Also get billing_model to check if subscription-based
            .eq('id', organization_id)
            .single();

        if (orgError || !orgData || !orgData.twiml_app_sid) {
            console.error(`Error fetching org TwiML App SID for org ${organization_id}:`, orgError || 'Not found');
            throw new Error(`Organization TwiML App SID not found for org ${organization_id}.`);
        }
        const orgTwimlAppSid = orgData.twiml_app_sid;
        
        // Check if this is a subscription org - check billing_model first, then fallback to organization_subscriptions
        let isSubscriptionOrg = orgData.billing_model === 'subscription';
        
        // Fallback: If billing_model not set, check if org has an active subscription record
        if (!isSubscriptionOrg) {
            try {
                const { data: subscriptionCheck, error: subCheckError } = await supabase
                    .from('organization_subscriptions')
                    .select('id')
                    .eq('organization_id', organization_id)
                    .in('status', ['active', 'trialing'])
                    .limit(1);
                
                if (subCheckError) {
                    console.warn(`[DID] Error checking subscription status for org ${organization_id}:`, subCheckError.message);
                    // On error, continue with isSubscriptionOrg=false - will use balance billing as safe default
                } else if (subscriptionCheck && subscriptionCheck.length > 0) {
                    isSubscriptionOrg = true;
                    console.log(`[DID] Detected subscription org via organization_subscriptions table`);
                }
            } catch (subErr) {
                console.warn(`[DID] Exception checking subscription status:`, subErr.message);
                // Continue with default (balance billing)
            }
        }

        // Search for available numbers in the area code using the subaccount's client
        const availableNumbers = await orgTwilioClient.availablePhoneNumbers('US')
            .local.list({
                areaCode: areaCode,
                // voiceEnabled: true, // some SDK versions use this
                // smsEnabled: false, // example
                limit: 1
            });

        if (availableNumbers.length === 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`No available numbers found for area code ${areaCode} in subaccount for org ${organization_id}`);
            }
            return null;
        }

        // Purchase the first available number within the subaccount, associating with its TwiML App
        const purchasedNumber = await orgTwilioClient.incomingPhoneNumbers
            .create({
                phoneNumber: availableNumbers[0].phoneNumber,
                voiceApplicationSid: orgTwimlAppSid // TwiML App SID specific to this subaccount
            });
if (!DISABLE_DID_LOOKUP_LOGS) {
    console.log(`Successfully purchased number: ${purchasedNumber.phoneNumber} for org ${organization_id} in their subaccount.`);
}


        // BILLING: Check if this is a subscription org - first DID is free for subscription accounts
        const SETUP_FEE_CENTS = 150; // $1.50
        const MONTHLY_COST_CENTS = 150; // $1.50
        
        // Check if this is the first DID for a subscription org (first DID is free)
        let skipBalanceBilling = false;
        if (isSubscriptionOrg) {
            const { count: existingDIDCount } = await supabase
                .from('phone_numbers')
                .select('*', { count: 'exact', head: true })
                .eq('organization_id', organization_id)
                .eq('is_active', true);
            
            if ((existingDIDCount || 0) === 0) {
                skipBalanceBilling = true;
                console.log(`✅ Subscription org - first DID is free, skipping balance billing`);
            }
        }
        
        if (!skipBalanceBilling) {
            try {
                // Check organization balance (only for non-subscription or additional DIDs)
                const balanceResult = await billingService.getOrganizationBalance(organization_id);
                const currentBalance = balanceResult?.balance || 0;
                const balanceInCents = Math.round(currentBalance * 100);
                
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`💰 Organization balance: $${currentBalance.toFixed(2)} (${balanceInCents} cents)`);
                }
                
                // If insufficient balance, attempt auto-refill via Stripe
                if (balanceInCents < SETUP_FEE_CENTS) {
                    console.log(`⚠️ Insufficient balance for DID purchase. Attempting auto-refill...`);
                    
                    // Trigger auto-refill (this will use Stripe to add funds if auto_recharge is enabled)
                    const refillResult = await billingService.attemptAutoRefill(organization_id, SETUP_FEE_CENTS / 100);
                    
                    if (!refillResult.success) {
                        console.error(`❌ Auto-refill failed: ${refillResult.error}`);
                        
                        // Release the Twilio number we just purchased since we can't charge for it
                        try {
                            await orgTwilioClient.incomingPhoneNumbers(purchasedNumber.sid).remove();
                            console.log(`🔄 Released Twilio number ${purchasedNumber.phoneNumber} due to billing failure`);
                        } catch (releaseError) {
                            console.error(`Failed to release Twilio number:`, releaseError);
                        }
                        
                        throw new Error(`Insufficient balance and auto-refill failed. Please add funds to your account.`);
                    }
                    
                    console.log(`✅ Auto-refill successful. New balance: $${refillResult.newBalance}`);
                }
                
                // Deduct the setup fee from organization balance
                const deductResult = await billingService.debitBalance(
                    organization_id,
                    SETUP_FEE_CENTS / 100,
                    `DID setup fee for ${purchasedNumber.phoneNumber}`
                );
                
                if (!deductResult.success) {
                    console.error(`❌ Failed to deduct balance: ${deductResult.error}`);
                    
                    // Release the Twilio number
                    try {
                        await orgTwilioClient.incomingPhoneNumbers(purchasedNumber.sid).remove();
                        console.log(`🔄 Released Twilio number ${purchasedNumber.phoneNumber} due to billing failure`);
                    } catch (releaseError) {
                        console.error(`Failed to release Twilio number:`, releaseError);
                    }
                    
                    throw new Error(`Failed to charge setup fee: ${deductResult.error}`);
                }
                
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`✅ Charged $1.50 setup fee. New balance: $${deductResult.newBalance?.toFixed(2)}`);
                }
            } catch (billingError) {
                console.error(`Billing error during DID purchase:`, billingError);
                throw billingError;
            }
        }

        // Add to our database with billing fields
        const nextBillingDate = new Date();
        nextBillingDate.setDate(nextBillingDate.getDate() + 30); // Bill in 30 days
        
        const { data, error } = await supabase
            .from('phone_numbers')
            .insert({
                phone_number: purchasedNumber.phoneNumber,
                area_code: areaCode,
                is_active: true,
                created_at: new Date().toISOString(),
                organization_id,
                setup_cost: 1.50,
                monthly_cost: 1.50,
                billing_status: 'active',
                next_billing_date: nextBillingDate.toISOString(),
                last_billing_date: new Date().toISOString(),
                billing_failure_count: 0
            })
            .select()
            .single();

        if (error) {
            console.error('Error adding number to database:', error);
            return null;
        }
        
        // Log billing event
        try {
            await supabase
                .from('phone_number_billing_events')
                .insert({
                    phone_number_id: data.id,
                    organization_id: organization_id,
                    event_type: 'initial_charge',
                    amount_cents: SETUP_FEE_CENTS,
                    status: 'success',
                    metadata: {
                        phone_number: purchasedNumber.phoneNumber,
                        area_code: areaCode,
                        next_billing_date: nextBillingDate.toISOString()
                    }
                });
        } catch (logError) {
            console.error('Failed to log billing event:', logError);
            // Don't fail the purchase if logging fails
        }

        return purchasedNumber.phoneNumber;
    } catch (error) {
        console.error(`Error purchasing number for area code ${areaCode}:`, error);
        return null;
    }
}

class Mutex {
    constructor() {
        this._locked = false;
        this._waiting = [];
    }

    acquire() {
        return new Promise(resolve => {
            if (!this._locked) {
                this._locked = true;
                resolve();
            } else {
                this._waiting.push(resolve);
            }
        });
    }

    release() {
        if (this._waiting.length > 0) {
            const nextResolve = this._waiting.shift();
            nextResolve();
        } else {
            this._locked = false;
        }
    }
}

const provisionMutex = new Mutex();

// Function to automatically purchase DIDs for missing coverage
async function autoProvisionDIDs() {
    await provisionMutex.acquire();
    try {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('\n=== Auto-Provisioning DIDs ===');
        }

        // Get all required area codes
        const { data: requiredCodes, error: requiredError } = await supabase
            .from('required_area_codes')
            .select('*')
            .order('state');

        if (requiredError) throw requiredError;

        // Get all active DIDs
        const { data: activeDIDs, error: didsError } = await supabase
            .from('phone_numbers')
            .select('*')
            .eq('is_active', true);

        if (didsError) throw didsError;

        // Create a set of available area codes
        const availableAreaCodes = new Set(activeDIDs.map(did => did.area_code));
        
        // Track results
        const results = {
            attempted: 0,
            successful: 0,
            failed: 0,
            skipped: 0
        };

        // Process each required area code
        for (const required of requiredCodes) {
            if (!availableAreaCodes.has(required.area_code)) {
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`\nAttempting to provision DID for ${required.area_code} (${required.state})`);
                }
                results.attempted++;

                const purchasedNumber = await purchaseNewDID(required.area_code);
                
                if (purchasedNumber) {
                    if (!DISABLE_DID_LOOKUP_LOGS) {
                        console.log(`✅ Successfully provisioned ${purchasedNumber} for ${required.area_code}`);
                    }
                    results.successful++;
                } else {
                    if (!DISABLE_DID_LOOKUP_LOGS) {
                        console.log(`❌ Failed to provision number for ${required.area_code}`);
                    }
                    results.failed++;
                }

                // Add a small delay between purchases to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));
            } else {
                results.skipped++;
            }
        }

        // Log final results
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log('\n=== Auto-Provisioning Results ===');
            console.log(`Total Required: ${requiredCodes.length}`);
            console.log(`Already Covered: ${results.skipped}`);
            console.log(`Attempted: ${results.attempted}`);
            console.log(`Successful: ${results.successful}`);
            console.log(`Failed: ${results.failed}`);
            console.log('================================\n');
        }

        return results;
    } catch (error) {
        console.error('Error in auto-provisioning:', error);
        throw error;
    }
}

// --- Reporting Implementations ---

// Helper to extract area code (assuming 'area_code' column exists)
// Reusing logic from checkDIDCoverage implicitly
// function extractAreaCode(phoneNumber) { ... } // Not needed if area_code column exists

export async function getDIDsAreaCodes(organization_id) {
  try {
    if (!organization_id) {
      // console.error('getDIDsAreaCodes: organization_id is required'); // Optional log
      return []; // Or throw error, depending on desired strictness
    }
    // Query the 'phone_numbers' table for active DIDs for the specific organization
    const { data, error } = await supabase
      .from('phone_numbers')
      .select('area_code') // Select the area_code column directly
      .eq('is_active', true)
      .eq('organization_id', organization_id); // Filter by organization_id

    if (error) {
      if (!DISABLE_DID_LOOKUP_LOGS) {
        console.error(`Error fetching DIDs for area codes for org ${organization_id}:`, error);
      }
      return [];
    }

    // Extract unique area codes
    const areaCodes = new Set(data.map(did => did.area_code).filter(code => code)); // Filter out null/empty codes

    return Array.from(areaCodes);

  } catch (err) {
    console.error(`Unexpected error in getDIDsAreaCodes for org ${organization_id}:`, err);
    return [];
  }
}

export async function getMissingAreaCodes(organization_id) {
  try {
    if (!organization_id) {
      // console.error('getMissingAreaCodes: organization_id is required'); // Optional log
      return [];
    }
    // Reuse the existing coverage check logic, now passing organization_id
    const coverageResult = await checkDIDCoverage(organization_id);
    // Extract just the area code strings from the missingCoverage array
    // Ensure coverageResult and missingCoverage are not null before mapping
    return coverageResult && coverageResult.missingCoverage ? coverageResult.missingCoverage.map(code => code.area_code) : [];
  } catch (err) {
    console.error(`Unexpected error in getMissingAreaCodes for org ${organization_id}:`, err);
    // Return empty array or re-throw based on desired error handling
    return [];
  }
}

// New enhanced functions using the DID service architecture

/**
 * Check if auto-provisioning is on cooldown for an organization
 * @param {string} organizationId - Organization ID
 * @returns {boolean} True if on cooldown
 */
function isAutoProvisioningOnCooldown(organizationId) {
    const cooldownEnd = autoProvisioningCooldowns.get(organizationId);
    if (!cooldownEnd) return false;
    
    if (Date.now() > cooldownEnd) {
        autoProvisioningCooldowns.delete(organizationId);
        return false;
    }
    return true;
}

/**
 * Set auto-provisioning cooldown for an organization
 * @param {string} organizationId - Organization ID
 * @param {number} durationMs - Cooldown duration in milliseconds (default: 1 hour)
 */
function setAutoProvisioningCooldown(organizationId, durationMs = 60 * 60 * 1000) {
    autoProvisioningCooldowns.set(organizationId, Date.now() + durationMs);
}

/**
 * Check if an organization needs Twilio provisioning
 * @param {string} organizationId - Organization ID
 * @returns {Promise<{needsProvisioning: boolean, orgName: string|null}>}
 */
async function checkOrgNeedsTwilioProvisioning(organizationId) {
    try {
        const { data: org, error } = await supabase
            .from('organizations')
            .select('name, twilio_account_sid, twilio_auth_token, twiml_app_sid')
            .eq('id', organizationId)
            .single();

        if (error || !org) {
            return { needsProvisioning: false, orgName: null };
        }

        // Check if Twilio credentials are missing or incomplete
        const needsProvisioning = !org.twilio_account_sid || 
                                   !org.twilio_auth_token || 
                                   !org.twiml_app_sid;
        
        return { needsProvisioning, orgName: org.name };
    } catch (error) {
        console.error(`[checkOrgNeedsTwilioProvisioning] Error checking org ${organizationId}:`, error);
        return { needsProvisioning: false, orgName: null };
    }
}

/**
 * Attempt to auto-provision Twilio for an organization
 * @param {string} organizationId - Organization ID
 * @param {string} orgName - Organization name
 * @returns {Promise<boolean>} True if provisioning succeeded
 */
async function attemptAutoProvisioning(organizationId, orgName) {
    try {
        console.log(`🔧 [AutoProvisioning] Attempting automatic Twilio provisioning for org ${organizationId}: ${orgName}`);
        
        // Check if provisioning service is available
        if (!TwilioProvisioningService.isAvailable()) {
            console.warn(`[AutoProvisioning] Twilio provisioning service not available (missing credentials)`);
            return false;
        }
        
        // Attempt provisioning
        const result = await TwilioProvisioningService.provisionTwilioForOrganization(organizationId, orgName);
        
        if (result.success) {
            console.log(`✅ [AutoProvisioning] Successfully provisioned Twilio for org ${organizationId}`);
            console.log(`   SubAccount SID: ${result.subaccountSid}`);
            console.log(`   TwiML App SID: ${result.twimlAppSid}`);
            
            // Log this as an audit event
            await auditService.logAction({
                organization_id: organizationId,
                action: 'auto_provision_twilio',
                resource_type: 'organization',
                status: 'success',
                details: {
                    subaccount_sid: result.subaccountSid,
                    twiml_app_sid: result.twimlAppSid,
                    trigger: 'did_search_credential_failure'
                }
            }).catch(err => console.warn('[AutoProvisioning] Failed to log audit:', err));
            
            return true;
        }
        
        return false;
    } catch (error) {
        console.error(`❌ [AutoProvisioning] Failed to provision Twilio for org ${organizationId}:`, error);
        
        // Log the failure
        await auditService.logAction({
            organization_id: organizationId,
            action: 'auto_provision_twilio',
            resource_type: 'organization',
            status: 'failed',
            details: {
                error: error.message,
                trigger: 'did_search_credential_failure'
            }
        }).catch(err => console.warn('[AutoProvisioning] Failed to log audit:', err));
        
        return false;
    }
}

/**
 * Search for available DIDs using the new architecture
 */
async function searchAvailableDIDs(organization_id, filters = {}, userId = null) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔍 [searchAvailableDIDs] Starting DID search for org: ${organization_id}`);
            console.log(`   Filters:`, JSON.stringify(filters, null, 2));
        }

        let searchResult;
        let attemptedAutoProvisioning = false;
        
        try {
            searchResult = await didService.searchAvailableNumbers(organization_id, filters);
        } catch (searchError) {
            // Check if this is a credential-related error that might be fixable via auto-provisioning
            const isCredentialError = searchError.message?.includes('Invalid Twilio credentials') ||
                                       searchError.message?.includes('No active carrier configuration') ||
                                       searchError.message?.includes('Twilio credentials not configured') ||
                                       searchError.message?.includes('Failed to decrypt');
            
            if (isCredentialError) {
                console.warn(`⚠️ [searchAvailableDIDs] Credential error detected for org ${organization_id}: ${searchError.message}`);
                
                // Check cooldown before attempting auto-provisioning
                if (!isAutoProvisioningOnCooldown(organization_id)) {
                    const { needsProvisioning, orgName } = await checkOrgNeedsTwilioProvisioning(organization_id);
                    
                    if (needsProvisioning && orgName) {
                        console.log(`🔄 [searchAvailableDIDs] Organization needs Twilio provisioning, attempting auto-fix...`);
                        
                        // Set cooldown immediately to prevent concurrent attempts
                        setAutoProvisioningCooldown(organization_id);
                        attemptedAutoProvisioning = true;
                        
                        const provisioningSuccess = await attemptAutoProvisioning(organization_id, orgName);
                        
                        if (provisioningSuccess) {
                            // Clear the DID service cache for this org so it picks up new credentials
                            didService.carrierAdapters?.delete(`${organization_id}-Twilio`);
                            
                            console.log(`🔄 [searchAvailableDIDs] Retrying search after successful provisioning...`);
                            
                            // Retry the search
                            try {
                                searchResult = await didService.searchAvailableNumbers(organization_id, filters);
                            } catch (retryError) {
                                console.error(`❌ [searchAvailableDIDs] Search failed even after provisioning:`, retryError.message);
                                throw retryError;
                            }
                        } else {
                            // Provisioning failed, throw original error
                            throw searchError;
                        }
                    } else {
                        // Org doesn't need provisioning or name not found - throw original error
                        throw searchError;
                    }
                } else {
                    console.log(`⏳ [searchAvailableDIDs] Auto-provisioning on cooldown for org ${organization_id}`);
                    throw searchError;
                }
            } else {
                // Not a credential error, re-throw
                throw searchError;
            }
        }
        
        // Also check for credential errors in returned result (not just exceptions)
        // Some adapters return { success: false, error: '...' } instead of throwing
        if (searchResult && !searchResult.success && searchResult.error && !attemptedAutoProvisioning) {
            const isCredentialError = searchResult.error.includes('Invalid Twilio credentials') ||
                                      searchResult.error.includes('No active carrier configuration') ||
                                      searchResult.error.includes('Twilio credentials not configured') ||
                                      searchResult.error.includes('Failed to decrypt');
            
            if (isCredentialError) {
                console.warn(`⚠️ [searchAvailableDIDs] Credential error in result for org ${organization_id}: ${searchResult.error}`);
                
                // Check cooldown before attempting auto-provisioning
                if (!isAutoProvisioningOnCooldown(organization_id)) {
                    const { needsProvisioning, orgName } = await checkOrgNeedsTwilioProvisioning(organization_id);
                    
                    if (needsProvisioning && orgName) {
                        console.log(`🔄 [searchAvailableDIDs] Organization needs Twilio provisioning (from result), attempting auto-fix...`);
                        
                        // Set cooldown immediately to prevent concurrent attempts
                        setAutoProvisioningCooldown(organization_id);
                        attemptedAutoProvisioning = true;
                        
                        const provisioningSuccess = await attemptAutoProvisioning(organization_id, orgName);
                        
                        if (provisioningSuccess) {
                            // Clear the DID service cache for this org so it picks up new credentials
                            didService.carrierAdapters?.delete(`${organization_id}-Twilio`);
                            
                            console.log(`🔄 [searchAvailableDIDs] Retrying search after successful provisioning (from result)...`);
                            
                            // Retry the search
                            try {
                                searchResult = await didService.searchAvailableNumbers(organization_id, filters);
                            } catch (retryError) {
                                console.error(`❌ [searchAvailableDIDs] Search failed even after provisioning:`, retryError.message);
                                // Return original failed result rather than throwing
                            }
                        }
                    }
                } else {
                    console.log(`⏳ [searchAvailableDIDs] Auto-provisioning on cooldown for org ${organization_id}`);
                }
            }
        }
        
        // Log the raw search result
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`📋 [searchAvailableDIDs] Search result:`, {
                success: searchResult.success,
                error: searchResult.error,
                numbersCount: searchResult.numbers?.length || 0,
                hasMetadata: !!searchResult.metadata,
                autoProvisioned: attemptedAutoProvisioning
            });
        }

        if (searchResult.success && searchResult.numbers && searchResult.numbers.length > 0) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`✅ [searchAvailableDIDs] Found ${searchResult.numbers.length} available numbers`);
                console.log(`   First 5 results:`);
                searchResult.numbers.slice(0, 5).forEach((num, i) => {
                    console.log(`   ${i + 1}. ${num.phoneNumber} - ${num.locality}, ${num.region} ($${num.monthlyPrice}/mo)`);
                });
            }
        } else if (!searchResult.success) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`❌ [searchAvailableDIDs] Search failed:`, searchResult.error);
            }
        } else {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`⚠️  [searchAvailableDIDs] No numbers found matching criteria`);
            }
        }
        
        if (userId) {
            await auditService.logAction({
                organization_id,
                user_id: userId,
                action: 'search',
                resource_type: 'did',
                status: searchResult.success ? 'success' : 'failed',
                details: { 
                    filters, 
                    results_count: searchResult.numbers?.length || 0,
                    auto_provisioned: attemptedAutoProvisioning 
                }
            });
        }

        return searchResult;
    } catch (error) {
        console.error('❌ [searchAvailableDIDs] Error searching available DIDs:', error);
        console.error('   Error stack:', error.stack);
        throw error;
    }
}

/**
 * Purchase a DID using the new architecture
 */
async function purchaseDIDEnhanced(organization_id, phoneNumber, config = {}, userId = null) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const purchaseResult = await didService.purchaseNumber(organization_id, phoneNumber, config, userId);
        
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Successfully purchased DID: ${phoneNumber} for org ${organization_id} using new architecture`);
        }
        return {
            success: true,
            phoneNumber: purchaseResult.phoneNumber,
            id: purchaseResult.id,
            costs: purchaseResult.costs,
            carrier: purchaseResult.carrier
        };
    } catch (error) {
        console.error(`Failed to purchase DID ${phoneNumber} for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Release a DID using the new architecture
 */
async function releaseDIDEnhanced(organization_id, phoneNumberId, userId = null) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const releaseResult = await didService.releaseNumber(organization_id, phoneNumberId, userId);
        
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`Successfully released DID ID: ${phoneNumberId} for org ${organization_id}`);
        }
        return releaseResult;
    } catch (error) {
        console.error(`Failed to release DID ${phoneNumberId} for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Get organization balance and usage information
 */
async function getOrganizationBalance(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const balance = await billingService.getOrganizationBalance(organization_id);
        return balance;
    } catch (error) {
        console.error(`Failed to get balance for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Get DID usage records for an organization
 */
async function getDIDUsageRecords(organization_id, filters = {}) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const { data: usageRecords, error } = await supabase
            .from('did_usage_records')
            .select(`
                *,
                phone_numbers(phone_number, area_code)
            `)
            .eq('organization_id', organization_id)
            .order('created_at', { ascending: false });

        if (error) {
            throw error;
        }

        return usageRecords;
    } catch (error) {
        console.error(`Failed to get usage records for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Get organization DID quotas and limits
 */
async function getOrganizationQuotas(organization_id) {
    try {
        if (!organization_id) {
            throw new Error('organization_id is required');
        }

        const { data: quotas, error } = await supabase
            .from('organization_did_quotas')
            .select('*')
            .eq('organization_id', organization_id)
            .eq('is_active', true);

        if (error) {
            throw error;
        }

        return quotas;
    } catch (error) {
        console.error(`Failed to get quotas for org ${organization_id}:`, error);
        throw error;
    }
}

/**
 * Provision a dedicated voicemail number for an organization
 * @param {string} organizationId - Organization ID
 * @param {string} areaCode - Optional area code preference for voicemail number
 * @returns {Promise<Object>} Provisioned voicemail number details
 */
async function provisionVoicemailNumber(organizationId, areaCode = null) {
    try {
        if (!organizationId) {
            throw new Error('organizationId is required to provision voicemail number');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔊 [provisionVoicemailNumber] Starting voicemail number provisioning for org: ${organizationId}`);
        }

        // Check if organization already has a voicemail number
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('default_voicemail_number, name')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            throw new Error(`Failed to fetch organization: ${orgError.message}`);
        }

        if (orgData.default_voicemail_number) {
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`🔊 Organization ${organizationId} already has voicemail number: ${orgData.default_voicemail_number}`);
            }
            return {
                success: true,
                voicemail_number: orgData.default_voicemail_number,
                action: 'existing',
                organization_id: organizationId
            };
        }

        // Try to assign an existing available number first
        let voicemailNumber = null;
        
        if (areaCode) {
            // Try to get an available number for the specified area code
            voicemailNumber = await getAvailableDIDByAreaCode(areaCode, organizationId, true);
            if (voicemailNumber) {
                if (!DISABLE_DID_LOOKUP_LOGS) {
                    console.log(`🔊 Using existing DID ${voicemailNumber} from area code ${areaCode} for voicemail`);
                }
            }
        }

        // If no existing number found, try to purchase a new one
        if (!voicemailNumber) {
            const targetAreaCode = areaCode || '800'; // Default to toll-free if no preference
            voicemailNumber = await purchaseNewDID(targetAreaCode, organizationId);
            
            if (!voicemailNumber) {
                throw new Error(`Failed to purchase new DID for voicemail (area code: ${targetAreaCode})`);
            }
            
            if (!DISABLE_DID_LOOKUP_LOGS) {
                console.log(`🔊 Purchased new DID ${voicemailNumber} for voicemail (area code: ${targetAreaCode})`);
            }
        }

        // Configure the number for voicemail webhooks
        const webhookConfigured = await configureVoicemailNumberWebhook(voicemailNumber, organizationId);
        
        if (!webhookConfigured) {
            console.warn(`⚠️ Failed to configure voicemail webhook for ${voicemailNumber}, but continuing with provisioning`);
        }

        // Update database using the existing provision_voicemail_number function
        const dbResult = await updateOrganizationVoicemailNumber(organizationId, voicemailNumber);
        
        if (!dbResult.success) {
            throw new Error(`Failed to update database with voicemail number: ${dbResult.error}`);
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Successfully provisioned voicemail number ${voicemailNumber} for organization ${organizationId}`);
        }

        // Log the provisioning event
        await auditService.logAction({
            organization_id: organizationId,
            action: 'provision_voicemail_number',
            resource_type: 'voicemail',
            status: 'success',
            details: {
                voicemail_number: voicemailNumber,
                area_code: areaCode,
                webhook_configured: webhookConfigured,
                organization_name: orgData.name
            }
        });

        return {
            success: true,
            voicemail_number: voicemailNumber,
            webhook_configured: webhookConfigured,
            action: 'provisioned',
            organization_id: organizationId
        };

    } catch (error) {
        console.error(`❌ [provisionVoicemailNumber] Error provisioning voicemail number for org ${organizationId}:`, error);
        
        // Log the failed attempt
        await auditService.logAction({
            organization_id: organizationId,
            action: 'provision_voicemail_number_failed',
            resource_type: 'voicemail',
            status: 'failed',
            details: {
                error: error.message,
                area_code: areaCode
            }
        });

        throw error;
    }
}

/**
 * Assign an existing phone number for voicemail use
 * @param {string} organizationId - Organization ID
 * @param {string} phoneNumber - Phone number to assign for voicemail
 * @returns {Promise<Object>} Assignment result
 */
async function assignExistingNumberForVoicemail(organizationId, phoneNumber) {
    try {
        if (!organizationId || !phoneNumber) {
            throw new Error('organizationId and phoneNumber are required');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔊 [assignExistingNumberForVoicemail] Assigning ${phoneNumber} for voicemail to org: ${organizationId}`);
        }

        // Verify the organization owns this number
        const isOwned = await verifyTwilioDIDOwnership(phoneNumber, organizationId);
        if (!isOwned) {
            throw new Error(`Organization ${organizationId} does not own phone number ${phoneNumber}`);
        }

        // Configure for voicemail webhooks
        const webhookConfigured = await configureVoicemailNumberWebhook(phoneNumber, organizationId);
        
        if (!webhookConfigured) {
            console.warn(`⚠️ Failed to configure voicemail webhook for ${phoneNumber}, but continuing with assignment`);
        }

        // Update database
        const dbResult = await updateOrganizationVoicemailNumber(organizationId, phoneNumber);
        
        if (!dbResult.success) {
            throw new Error(`Failed to update database: ${dbResult.error}`);
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Successfully assigned ${phoneNumber} for voicemail to organization ${organizationId}`);
        }

        return {
            success: true,
            voicemail_number: phoneNumber,
            webhook_configured: webhookConfigured,
            action: 'assigned',
            organization_id: organizationId
        };

    } catch (error) {
        console.error(`❌ [assignExistingNumberForVoicemail] Error assigning ${phoneNumber} for voicemail:`, error);
        throw error;
    }
}

/**
 * Update organization voicemail number in database
 * @param {string} organizationId - Organization ID
 * @param {string} voicemailNumber - Voicemail phone number
 * @returns {Promise<Object>} Update result
 */
async function updateOrganizationVoicemailNumber(organizationId, voicemailNumber) {
    try {
        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`📊 [updateOrganizationVoicemailNumber] Updating database for org ${organizationId} with voicemail number ${voicemailNumber}`);
        }

        // Use the database function to update both organizations and receptionist_configs
        const { error: provisionError } = await supabase
            .rpc('provision_voicemail_number', {
                org_id: organizationId,
                phone_number: voicemailNumber
            });

        if (provisionError) {
            throw new Error(`Database provisioning failed: ${provisionError.message}`);
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Database updated successfully for voicemail number ${voicemailNumber}`);
        }

        return {
            success: true,
            organization_id: organizationId,
            voicemail_number: voicemailNumber
        };

    } catch (error) {
        console.error(`❌ [updateOrganizationVoicemailNumber] Database update failed:`, error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Configure Twilio webhook for voicemail number
 * @param {string} phoneNumber - Phone number to configure
 * @param {string} organizationId - Organization ID
 * @returns {Promise<boolean>} Configuration success
 */
async function configureVoicemailNumberWebhook(phoneNumber, organizationId) {
    try {
        if (!phoneNumber || !organizationId) {
            throw new Error('phoneNumber and organizationId are required');
        }

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`🔗 [configureVoicemailNumberWebhook] Configuring webhook for ${phoneNumber}`);
        }

        const orgTwilioClient = await getTwilioClientForOrganization(organizationId);

        // Find the phone number in the organization's Twilio subaccount
        const numbers = await orgTwilioClient.incomingPhoneNumbers.list({
            phoneNumber: phoneNumber,
            limit: 1
        });

        if (numbers.length === 0) {
            console.warn(`⚠️ Phone number ${phoneNumber} not found in Twilio subaccount for org ${organizationId}`);
            return false;
        }

        // Get the base URL for webhooks - this would typically come from environment config
        const baseUrl = process.env.WEBHOOK_BASE_URL || process.env.BASE_URL || 'https://your-domain.com';
        const voicemailWebhookUrl = `${baseUrl}/api/voicemail/incoming`;

        // Configure the phone number for voicemail
        await orgTwilioClient.incomingPhoneNumbers(numbers[0].sid).update({
            voiceUrl: voicemailWebhookUrl,
            voiceMethod: 'POST',
            voiceFallbackUrl: `${baseUrl}/api/voicemail/fallback`,
            voiceFallbackMethod: 'POST'
        });

        if (!DISABLE_DID_LOOKUP_LOGS) {
            console.log(`✅ Configured voicemail webhook for ${phoneNumber}: ${voicemailWebhookUrl}`);
        }

        return true;

    } catch (error) {
        console.error(`❌ [configureVoicemailNumberWebhook] Error configuring webhook for ${phoneNumber}:`, error);
        return false;
    }
}

/**
 * Get organization's voicemail number and settings
 * @param {string} organizationId - Organization ID
 * @returns {Promise<Object>} Voicemail configuration
 */
async function getOrganizationVoicemailConfig(organizationId) {
    try {
        if (!organizationId) {
            throw new Error('organizationId is required');
        }

        // Get organization voicemail settings
        const { data: orgData, error: orgError } = await supabase
            .from('organizations')
            .select('default_voicemail_number, voicemail_settings')
            .eq('id', organizationId)
            .single();

        if (orgError) {
            throw new Error(`Failed to fetch organization: ${orgError.message}`);
        }

        // Get receptionist voicemail settings
        const { data: receptionistConfigs, error: configError } = await supabase
            .from('receptionist_configs')
            .select('voicemail_enabled, voicemail_number, voicemail_greeting, voicemail_max_duration, agent_id')
            .eq('organization_id', organizationId)
            .eq('voicemail_enabled', true);

        if (configError) {
            console.warn(`Warning: Failed to fetch receptionist configs: ${configError.message}`);
        }

        return {
            success: true,
            organization_id: organizationId,
            default_voicemail_number: orgData.default_voicemail_number,
            voicemail_settings: orgData.voicemail_settings || {},
            receptionist_configs: receptionistConfigs || [],
            has_voicemail: !!orgData.default_voicemail_number
        };

    } catch (error) {
        console.error(`❌ [getOrganizationVoicemailConfig] Error getting voicemail config for org ${organizationId}:`, error);
        throw error;
    }
}

// Export all necessary functions
export {
    getMatchingDID,
    canCallPhoneNumber, // NEW: Fast pre-validation for autodialer queue filtering
    addDID,
    removeDID,
    listActiveDIDs,
    verifyTwilioDIDOwnership,
    configureDIDWithTwiMLApp,
    getDIDByAreaCode,
    getAllDIDsByAreaCode,
    getAvailableDIDByAreaCode,
    checkDIDCoverage,
    autoProvisionDIDs,
    purchaseNewDID,
    // New enhanced functions
    searchAvailableDIDs,
    purchaseDIDEnhanced,
    releaseDIDEnhanced,
    getOrganizationBalance,
    getDIDUsageRecords,
    getOrganizationQuotas,
    // Voicemail provisioning functions
    provisionVoicemailNumber,
    assignExistingNumberForVoicemail,
    updateOrganizationVoicemailNumber,
    configureVoicemailNumberWebhook,
    getOrganizationVoicemailConfig,
    // Performance cache management functions
    clearTwilioOwnershipCache,
    clearDIDAvailabilityCache,
    clearCallLimitCache,
    clearNegativeAreaCodeCache,
    clearAllDIDCaches,
    getDIDCacheStats
    // getDIDsAreaCodes and getMissingAreaCodes are exported above as named exports
};
