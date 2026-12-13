@echo off
chcp 65001 >nul
title Nasilchilik
cd /d "%~dp0"
node dev.mjs --open
pause
