import tls from 'node:tls'

// Adds the certificate to the process trust store alongside the default CAs, so server and hostname validation stay enabled.
export const trustCertificate = (pem) => {
  tls.setDefaultCACertificates([...tls.getCACertificates('default'), pem])
}
