import { createClient } from '@supabase/supabase-js';
import twilio from 'twilio';
import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const TWILIO_MASTER_ACCOUNT_SID = process.env.TWILIO_MASTER_ACCOUNT_SID;
const TWILIO_MASTER_AUTH_TOKEN = process.env.TWILIO_MASTER_AUTH_TOKEN;
const ENCRYPTION_KEY_HEX = process.env.TWILIO_CREDENTIALS_ENCRYPTION_KEY;

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function encrypt(text) {
  if (!text || !ENCRYPTION_KEY_HEX) return null;
  const key = Buffer.from(ENCRYPTION_KEY_HEX, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return iv.toString('hex') + ':' + encrypted + ':' + authTag;
}

async function provisionOrg(orgId) {
  console.log(`Provisioning Twilio for org: ${orgId}`);
  
  const { data: org, error } = await supabase
    .from('organizations')
    .select('id, name, twilio_account_sid')
    .eq('id', orgId)
    .single();
    
  if (error || !org) {
    console.error('Organization not found:', error);
    return;
  }
  
  if (org.twilio_account_sid) {
    console.log('Organization already has Twilio credentials');
    return;
  }
  
  console.log(`Creating Twilio resources for: ${org.name}`);
  
  const masterClient = twilio(TWILIO_MASTER_ACCOUNT_SID, TWILIO_MASTER_AUTH_TOKEN);
  
  const subaccount = await masterClient.api.v2010.accounts.create({
    friendlyName: org.name
  });
  console.log('Subaccount created:', subaccount.sid);
  
  const subClient = twilio(subaccount.sid, subaccount.authToken);
  
  const apiKey = await subClient.newKeys.create({
    friendlyName: `${org.name.substring(0, 50)} API Key`
  });
  console.log('API Key created:', apiKey.sid);
  
  const appBaseUrl = process.env.APP_BASE_URL || 'http://localhost:3000';
  const twimlApp = await subClient.applications.create({
    friendlyName: `${org.name.substring(0, 55)} TwiML App`,
    voiceUrl: `${appBaseUrl}/api/v1/voice`,
    voiceMethod: 'POST'
  });
  console.log('TwiML App created:', twimlApp.sid);
  
  const encryptedToken = encrypt(subaccount.authToken);
  const encryptedSecret = encrypt(apiKey.secret);
  
  const { error: updateError } = await supabase
    .from('organizations')
    .update({
      twilio_account_sid: subaccount.sid,
      twilio_auth_token: encryptedToken,
      twilio_api_key: apiKey.sid,
      twilio_api_secret: encryptedSecret,
      twiml_app_sid: twimlApp.sid,
      status: 'active'
    })
    .eq('id', orgId);
    
  if (updateError) {
    console.error('Failed to update organization:', updateError);
    return;
  }
  
  console.log('SUCCESS: Twilio provisioned for', org.name);
}

const orgId = process.argv[2] || 'e1008e0e-7a50-446b-b45f-deab5c18c450';
provisionOrg(orgId).catch(console.error);
