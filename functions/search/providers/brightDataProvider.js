const {isBrightDataEnabled, createBrightDataSearchCache} =
  require('../services/brightDataSearchCache');

const searchBrightDataProducts = ({db, ...request}) =>
  createBrightDataSearchCache({db}).search(request);

module.exports = {isBrightDataEnabled, searchBrightDataProducts};
