import {createClient} from '@supabase/supabase-js';
import seed from './seed.json';
import {validateCatalog} from './core.js';
export const demo=new URLSearchParams(location.search).get('demo')==='1';
const config=window.SOLTANA_CONFIG||{};
export const configured=Boolean(config.supabaseUrl&&config.supabasePublishableKey);
export const client=configured?createClient(config.supabaseUrl,config.supabasePublishableKey):null;
const demoKey='soltana-explicit-demo-v1';
export const initialCatalog=()=>structuredClone(seed);
export async function loadCatalog(){
 if(demo){const raw=localStorage.getItem(demoKey);return raw?JSON.parse(raw):{document:initialCatalog(),version:0};}
 if(!client)throw new Error('La connexion Supabase n’est pas encore configurée.');
 const {data,error}=await client.from('menu_catalog').select('document,version').eq('id',1).single();
 if(error)throw new Error('Impossible de charger la carte. Vérifiez la connexion et réessayez.');return data;
}
export async function saveCatalog(document,version){
 validateCatalog(document);
 if(demo){const old=await loadCatalog();if(old.version!==version)throw new Error('La carte a changé dans un autre onglet. Actualisez avant de réessayer.');const result={document,version:version+1};localStorage.setItem(demoKey,JSON.stringify(result));return result;}
 const {data,error}=await client.rpc('save_menu_catalog',{new_document:document,expected_version:version});
 if(error){if(error.message.includes('CATALOG_CONFLICT'))throw new Error('La carte a changé sur un autre appareil. Actualisez avant de réessayer.');if(error.message.includes('NOT_ADMIN'))throw new Error('Votre session a expiré ou ce compte n’est pas administrateur. Reconnectez-vous.');throw new Error('Enregistrement refusé : '+error.message);}return data;
}
export async function isAdmin(){if(demo)return true;if(!client)return false;const {data:{user},error}=await client.auth.getUser();if(error||!user)return false;const {data}=await client.from('menu_admins').select('user_id').eq('user_id',user.id).maybeSingle();return Boolean(data);}
export async function preparePhoto(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw new Error('Choisissez une image JPG, PNG ou WebP de moins de 8 Mo.');
 const bitmap=await createImageBitmap(file);const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const blob=await new Promise(r=>canvas.toBlob(r,'image/webp',.85));if(!blob||blob.size>2*1024*1024)throw new Error('Cette image est trop lourde. Choisissez une photo plus petite.');return blob;
}
export async function uploadPhoto(blob){
 if(demo){throw new Error('L’envoi de photos nécessite Supabase. En démonstration, testez avec une URL HTTPS.');}
 const path=crypto.randomUUID()+'.webp';const {error}=await client.storage.from('menu-photos').upload(path,blob,{contentType:'image/webp',upsert:false});if(error)throw new Error('Photo non envoyée : '+error.message);return {path,url:client.storage.from('menu-photos').getPublicUrl(path).data.publicUrl};
}
export async function discardPhoto(path){if(client&&path)await client.storage.from('menu-photos').remove([path]);}
