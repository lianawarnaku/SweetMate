import AsyncStorage from '@react-native-async-storage/async-storage';
import { indexedHouseholdStorage, migrateHouseholdStorage } from './browserHouseholdStorage';
export default migrateHouseholdStorage(AsyncStorage, indexedHouseholdStorage());
