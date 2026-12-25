FROM alpine:3.23
RUN apk add --no-cache bash git python3
COPY before /before/
COPY after /after/
RUN git config --global user.name eval && git config --global user.email eval@localhost \
    && git init -q -b work /app && cp -r /before/. /app/ && cd /app && git add -A && git commit -qm before && git tag base \
    && git rm -rqf . && cp -r /after/. /app/ && git add -A && git commit -qm change && rm -rf /before /after
COPY guide.json /guide/guide.json
