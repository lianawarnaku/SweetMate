import AsyncStorage from "@react-native-async-storage/async-storage";
import { indexedOperationStorage, migrateOperationStorage } from "./browserOperationStorage";

export const operationStorage = migrateOperationStorage(
  AsyncStorage,
  indexedOperationStorage(),
  key => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("sweetmate-operation-journal");
    channel.postMessage(key);
    channel.close();
  },
);
