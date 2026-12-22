// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// Run ONCE, from the project folder:   mongosh --quiet --file infra/mongo-init.js
// resource-service (.NET) keeps its data in MongoDB. This creates the user it logs in with:
// stored in the "admin" database (hence ?authSource=admin in its connection string),
// allowed to read and write only the "resources" database. Collections are created by the service.
const admin = db.getSiblingDB('admin');
if (admin.getUser('resource')) {
  print('User resource already exists');
} else {
  admin.createUser({
    user: 'resource',
    pwd: 'resource123',
    roles: [{ role: 'readWrite', db: 'resources' }],
  });
  print('Created user resource (readWrite on the resources database)');
}
