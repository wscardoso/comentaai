FROM postgres:16-alpine
RUN apk add --no-cache rclone
COPY deploy/backup.sh deploy/backup-start.sh /opt/comentaai/
RUN sed -i 's/\r$//' /opt/comentaai/backup.sh /opt/comentaai/backup-start.sh
ENTRYPOINT ["/bin/sh", "/opt/comentaai/backup-start.sh"]
