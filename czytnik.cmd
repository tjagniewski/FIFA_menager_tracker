@echo off
title Czytnik statystyk FC 24
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0czytnik.ps1" %*
pause
