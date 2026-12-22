#!/bin/sh
# Phone Deck for a Mac or a Linux computer without Phone Deck installed: `curl <phone>/<code> | sh`.
# It installs nothing: it lives in this Terminal window and ends with it.
phonedeck() {
  for need in perl curl; do
    command -v "$need" >/dev/null 2>&1 || { echo "  Phone Deck: @@MSG_NEEDS@@ $need"; return 1; }
  done
  perl -MJSON::PP -MTime::HiRes -MDigest::SHA -MMIME::Base64 -MIO::Socket::INET -MFile::Temp -MIPC::Open2 -e 1 2>/dev/null || { echo "  Phone Deck: @@MSG_NEEDS@@ perl (JSON::PP, Time::HiRes, Digest::SHA, MIME::Base64)"; return 1; }
  perl /dev/fd/3 3<<'PHONEDECK_END' </dev/null
@@UNIX@@
PHONEDECK_END
}
# The last line, so half a download does nothing.
phonedeck
