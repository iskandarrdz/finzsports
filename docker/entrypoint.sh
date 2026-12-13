#!/bin/sh
set -e
cd /var/www/html
# Only the web container runs migrations (MongoDB indexes); queue and scheduler skip it
if [ "${RUN_MIGRATIONS:-0}" = "1" ]; then
  php artisan migrate --force
fi
# Queue / scheduler run as www-data, Apache drops to it by itself
case "$1" in
  apache2-foreground) exec "$@" ;;
  *) exec su -s /bin/sh www-data -c "exec $*" ;;
esac
