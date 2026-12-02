// Portals the bridge knows. `ready` = URL of a page only a logged-in user reaches.
// `needs` = cookies that must exist before sending (the portal's session cookies).
const PORTALS = {
  aqua: {
    name: "Aqua Dumbrăvița",
    origin: "https://aquadumbravita-portal.emsys.ro",
    cookieUrl: "https://aquadumbravita-portal.emsys.ro/self_utilities/",
    ready: /^https:\/\/aquadumbravita-portal\.emsys\.ro\/self_utilities\/oui\//,  // the logged-in app
    needs: ["JSESSIONID"],
    login: "https://aquadumbravita-portal.emsys.ro/self_utilities/",
  },
  orange: {
    name: "My Orange",
    origin: "https://www.orange.ro",
    cookieUrl: "https://www.orange.ro/",
    ready: /^https:\/\/www\.orange\.ro\/myaccount\/reshape\//,  // the logged-in My Orange app
    needs: [],
    login: "https://www.orange.ro/myaccount/",
  },
  ppc: {
    name: "myPPC",
    origin: "https://myppc.ppcenergy.ro",
    cookieUrl: "https://myppc.ppcenergy.ro/",
    ready: /^https:\/\/myppc\.ppcenergy\.ro\/(?!autentificare|$)/,  // any page but the login one
    needs: [],  // the site's cookie names change; Home Assistant validates the session itself
    login: "https://myppc.ppcenergy.ro/autentificare",
  },
};
