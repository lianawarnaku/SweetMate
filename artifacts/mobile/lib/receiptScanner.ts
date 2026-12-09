import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import type { ReceiptLine } from './receipt';

type NativeScanner={scan():Promise<string|null>;recognize(uri:string):Promise<{lines:ReceiptLine[]}>};
export function receiptScannerAvailable(){return Platform.OS!=='web'&&Boolean(requireOptionalNativeModule<NativeScanner>('SweetMateReceiptScanner'));}
async function photo(camera:boolean){
  if(camera){const permission=await ImagePicker.requestCameraPermissionsAsync();if(!permission.granted)throw new Error('Camera access is off. Allow it in your phone settings, or choose a receipt photo.');}
  const options:ImagePicker.ImagePickerOptions={mediaTypes:['images'],quality:.9,allowsEditing:false,allowsMultipleSelection:false,exif:false};
  const result=camera?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled?null:result.assets?.[0]?.uri??null;
}
export async function captureReceipt(source:'scan'|'photo'):Promise<string|null>{
  const scanner=requireOptionalNativeModule<NativeScanner>('SweetMateReceiptScanner');
  if(Platform.OS==='web'||!scanner)throw new Error('Receipt scanning needs an updated iPhone or Android app build. You can enter the expense manually.');
  if(source==='photo')return photo(false);
  if(Platform.OS==='ios'){
    const permission=await ImagePicker.requestCameraPermissionsAsync();
    if(!permission.granted)throw new Error('Camera access is off. Allow it in phone settings, or choose a receipt photo.');
  }
  try{return await scanner.scan();}
  catch(error){if(error&&typeof error==='object'&&'code' in error&&error.code==='E_SCANNER_UNAVAILABLE')return photo(true);throw error;}
}
export async function recognizeReceipt(uri:string){
  const scanner=requireOptionalNativeModule<NativeScanner>('SweetMateReceiptScanner');
  if(!scanner)throw new Error('Update the app to recognize receipt text.');
  return scanner.recognize(uri);
}
/** Only delete app-owned temporary copies, never original photo-library assets. */
export function discardReceipt(uri:string|null){
  if(!uri||!uri.startsWith('file://'))return;
  const owned=uri.startsWith(Paths.cache.uri);
  if(owned){try{const file=new File(uri);if(file.exists)file.delete();}catch{/* OS cache cleanup can remove an interrupted copy later. */}}
}
