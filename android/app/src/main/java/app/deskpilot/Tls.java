package app.deskpilot;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.io.ByteArrayInputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLServerSocketFactory;

/**
 * The phone's own certificate, made once and kept in the app's private files.
 * The PC's PowerShell window trusts it only by its fingerprint, which comes inside the script.
 */
final class Tls {
    private static final char[] PASS = "deskpilot".toCharArray();
    final SSLServerSocketFactory factory;
    /** SHA-256 of the certificate, lowercase hex. */
    final String fingerprint;
    /** SHA-256 of its public key in base64: what curl compares, on Mac and Linux. */
    final String keyPin;

    private Tls(SSLServerSocketFactory factory, String fingerprint, String keyPin) { this.factory = factory; this.fingerprint = fingerprint; this.keyPin = keyPin; }

    static Tls load(Context context) throws Exception {
        File file = new File(context.getFilesDir(), "phone.p12");
        KeyStore store = KeyStore.getInstance("PKCS12");
        if (file.exists()) {
            try (FileInputStream in = new FileInputStream(file)) { store.load(in, PASS); }
        } else {
            store.load(null, PASS);
            KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048, new SecureRandom());
            KeyPair pair = gen.generateKeyPair();
            X509Certificate cert = selfSigned(pair);
            store.setKeyEntry("phone", pair.getPrivate(), PASS, new Certificate[] { cert });
            File tmp = new File(context.getFilesDir(), "phone.p12.tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) { store.store(out, PASS); }
            if (!tmp.renameTo(file)) throw new IllegalStateException("could not keep the certificate");
        }
        KeyManagerFactory kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        kmf.init(store, PASS);
        SSLContext ssl = SSLContext.getInstance("TLS");
        ssl.init(kmf.getKeyManagers(), null, null);
        Certificate cert = store.getCertificate("phone");
        return new Tls(ssl.getServerSocketFactory(), Finder.sha256(cert.getEncoded()),
            android.util.Base64.encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(cert.getPublicKey().getEncoded()), android.util.Base64.NO_WRAP));
    }

    // ---- A self-signed X.509 certificate, written out in DER by hand: Android has no public API for it ----

    private static final byte[] SHA256_RSA = { 0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86, (byte) 0xf7, 0x0d, 0x01, 0x01, 0x0b };
    private static final byte[] COMMON_NAME = { 0x06, 0x03, 0x55, 0x04, 0x03 };

    private static X509Certificate selfSigned(KeyPair pair) throws Exception {
        byte[] algorithm = der(0x30, SHA256_RSA, new byte[] { 0x05, 0x00 });
        byte[] name = der(0x30, der(0x31, der(0x30, COMMON_NAME, der(0x0c, "DeskPilot phone".getBytes(StandardCharsets.UTF_8)))));
        long now = System.currentTimeMillis();
        byte[] validity = der(0x30, time(now - 86_400_000L), time(now + 20L * 365 * 86_400_000L));
        byte[] serial = new byte[16];
        new SecureRandom().nextBytes(serial);
        serial[0] &= 0x7f;
        byte[] tbs = der(0x30,
            der(0xa0, der(0x02, new byte[] { 0x02 })),
            der(0x02, new BigInteger(1, serial).toByteArray()),
            algorithm, name, validity, name,
            pair.getPublic().getEncoded());
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign((PrivateKey) pair.getPrivate());
        signer.update(tbs);
        byte[] sig = signer.sign();
        byte[] bits = new byte[sig.length + 1];
        System.arraycopy(sig, 0, bits, 1, sig.length);
        byte[] cert = der(0x30, tbs, algorithm, der(0x03, bits));
        return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(cert));
    }

    /** UTCTime, which covers dates up to 2049. */
    private static byte[] time(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("yyMMddHHmmss'Z'", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return der(0x17, f.format(new Date(ms)).getBytes(StandardCharsets.US_ASCII));
    }

    private static byte[] der(int tag, byte[]... parts) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        for (byte[] p : parts) body.write(p, 0, p.length);
        int n = body.size();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(tag);
        if (n < 0x80) out.write(n);
        else if (n < 0x100) { out.write(0x81); out.write(n); }
        else if (n < 0x10000) { out.write(0x82); out.write(n >> 8); out.write(n & 0xff); }
        else { out.write(0x83); out.write(n >> 16); out.write((n >> 8) & 0xff); out.write(n & 0xff); }
        byte[] b = body.toByteArray();
        out.write(b, 0, b.length);
        return out.toByteArray();
    }
}
