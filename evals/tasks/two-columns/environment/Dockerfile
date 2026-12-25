FROM alpine:3.23
RUN apk add --no-cache bash git python3
RUN git clone -q https://github.com/hakastein/bb-plugin-diff-guide.git /app && cd /app \
    && git checkout -q -B work ca80b572a5011ee0017497c87df0d9adaefec2a3 && git config user.name eval && git config user.email eval@localhost
COPY *.patch /patches/
RUN cd /app && for p in before change; do \
      if [ -s /patches/$p.patch ]; then git apply --index /patches/$p.patch && git commit -qm $p; fi; \
      if [ $p = before ]; then git tag base; fi; \
    done && rm -rf /patches && git remote remove origin
COPY guide.json /guide/guide.json
