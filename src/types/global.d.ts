import ResponseHelper from '../utils/ResponseHelper';

declare global {
    namespace NodeJS {
        interface Global {
     ResponseHelper: typeof ResponseHelper;
    //  db: Firestore;
        }
    }
}
