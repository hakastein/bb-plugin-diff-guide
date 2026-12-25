#!/bin/sh
if grep -q '"note"' /guide/guide.json; then echo 1; else echo 0; fi > /logs/verifier/reward.txt
