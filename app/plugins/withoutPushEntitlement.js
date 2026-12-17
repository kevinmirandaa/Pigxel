// Quita el permiso de notificaciones push: Pigxel solo usa avisos locales y un Apple ID gratis no puede firmarlo.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
