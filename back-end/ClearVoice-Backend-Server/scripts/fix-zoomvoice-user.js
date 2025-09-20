require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function createZoomVoiceUser() {
  console.log('Creating user record for zoomvoice@clearvoice.ai...');
  
  try {
    // First check if user already exists
    const { data: existingUser, error: checkError } = await supabase
      .from('users')
      .select('id, email, system_role')
      .eq('id', '1fd40992-5550-44ba-9a44-32dc5fc7714f')
      .single();
    
    if (existingUser) {
      console.log('User already exists:', existingUser);
      
      // Update to ensure master_admin role
      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update({ 
          system_role: 'master_admin',
          status: 'active',
          email: 'zoomvoice@clearvoice.ai',
          full_name: 'ZoomVoice Admin'
        })
        .eq('id', '1fd40992-5550-44ba-9a44-32dc5fc7714f')
        .select()
        .single();
      
      if (updateError) {
        console.error('Error updating user:', updateError);
        return;
      }
      
      console.log('User updated successfully:', updatedUser);
      return;
    }
    
    // User doesn't exist, create it
    const { data: newUser, error: insertError } = await supabase
      .from('users')
      .insert({
        id: '1fd40992-5550-44ba-9a44-32dc5fc7714f',
        email: 'zoomvoice@clearvoice.ai',
        full_name: 'ZoomVoice Admin',
        system_role: 'master_admin',
        status: 'active',
        username: 'zoomvoice',
        has_completed_onboarding: true,
        onboarding_status: 'completed',
        created_at: new Date().toISOString(),
        last_login: new Date().toISOString()
      })
      .select()
      .single();
    
    if (insertError) {
      console.error('Error creating user:', insertError);
      return;
    }
    
    console.log('User created successfully:', newUser);
    
  } catch (error) {
    console.error('Unexpected error:', error);
  }
}

createZoomVoiceUser();