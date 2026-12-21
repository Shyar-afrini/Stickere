// lucide-react-native ships ES modules only, which Jest can't load. Tests only need each icon to be a distinct
// value, so every icon is its own name.
module.exports = new Proxy({}, { get: (_, name) => (name === "__esModule" ? false : String(name)) });
