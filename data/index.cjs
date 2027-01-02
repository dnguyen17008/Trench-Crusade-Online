'use strict';
const {loadCatalog}=require('./catalog.cjs');
module.exports=loadCatalog(require('./library.cjs').catalog);
