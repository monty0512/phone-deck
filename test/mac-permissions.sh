# For GitHub's own Macs only: what a person allows in System Settings, so the tests can see it work.
[ -n "$GITHUB_ACTIONS" ] || { echo "only on GitHub's machines"; exit 1; }
# The system may be writing there too: wait for it, and say when it could not be.
put() { sudo sqlite3 -cmd ".timeout 10000" "$1" "$2" || echo "not allowed: $2"; }
for db in "$HOME/Library/Application Support/com.apple.TCC/TCC.db" "/Library/Application Support/com.apple.TCC/TCC.db"; do
  for c in /bin/bash /bin/sh /usr/bin/osascript /usr/bin/perl "$(command -v node)" /opt/hca/hosted-compute-agent /usr/local/opt/runner/provisioner/provisioner; do
    for s in kTCCServiceAudioCapture kTCCServiceAccessibility kTCCServiceScreenCapture kTCCServicePostEvent; do
      put "$db" "INSERT OR REPLACE INTO access(service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier_type,indirect_object_identifier) VALUES('$s','$c',1,2,3,1,0,'UNUSED')"
    done
    for t in com.google.Chrome com.apple.Safari com.apple.Music com.apple.systemevents com.apple.finder; do
      put "$db" "INSERT OR REPLACE INTO access(service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier_type,indirect_object_identifier) VALUES('kTCCServiceAppleEvents','$c',1,2,3,1,0,'$t')"
    done
  done
done
# What was read before is forgotten, so the new permissions count from now on.
sudo killall tccd || true
sleep 2
