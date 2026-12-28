"""
Tamweel+ settings.

Pattern taken from Optiflows (core/settings.py): dotenv, env lists, CORS allowlist,
DRF + SimpleJWT, throttles. Postgres, S3 and Celery branches are left out on purpose:
this project runs on SQLite with thread-backed jobs.
"""

import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
# The project's .env wins over variables already set on the machine (an old key there would
# otherwise hide the one written here)
load_dotenv(BASE_DIR / '.env', override=True)

# Some antivirus suites (Avast, AVG) set SSLKEYLOGFILE to a device of their own (\\.\aswMonFltProxy\…).
# Python's ssl module then tries to open it for every HTTPS client and fails with "Permission denied",
# which broke every Gemini call. A key log is never needed here: drop one Python cannot write to.
if os.environ.get('SSLKEYLOGFILE'):
    try:
        open(os.environ['SSLKEYLOGFILE'], 'a').close()  # what the ssl module does for each HTTPS client
    except OSError:
        os.environ.pop('SSLKEYLOGFILE')


def env_list(name, default=''):
    return [v.strip() for v in os.getenv(name, default).split(',') if v.strip()]


SECRET_KEY = os.getenv('SECRET_KEY', 'dev-only-insecure-key-change-me')
DEBUG = os.getenv('DEBUG', 'True').lower() == 'true'
ALLOWED_HOSTS = env_list('ALLOWED_HOSTS', '127.0.0.1,localhost')

GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '')
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-2.5-flash')
FALLBACK_MODEL = os.getenv('FALLBACK_MODEL', '')
AI_TIMEOUT_SECONDS = int(os.getenv('AI_TIMEOUT_SECONDS', '60'))
# Spoken messages: light models, tried in order. Each has its own daily free quota, separate from
# the document analysis models, so voice keeps working when GEMINI_MODEL's quota is used up.
TRANSCRIBE_MODELS = [m.strip() for m in os.getenv(
    'TRANSCRIBE_MODELS', 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-2.5-flash-lite,gemini-2.5-flash').split(',') if m.strip()]
# The assistant's voice in Tunisian (Gemini speech models, API v1beta), tried in order
SPEECH_MODELS = [m.strip() for m in os.getenv(
    'SPEECH_MODELS', 'gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts,gemini-3.8-flash-tts').split(',') if m.strip()]

# Jobs run in daemon threads. Tests set this to False to run them inline.
JOBS_ASYNC = os.getenv('JOBS_ASYNC', 'True').lower() == 'true'

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'corsheaders',
    'common',
    'accounts',
    'profiles',
    'documents',
    'scoring',
    'guarantees',
    'credit',
    'solidarity',
    'assistant',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'core.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'core.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
        # Jobs write from threads; give SQLite time to release its lock. IMMEDIATE takes the write lock
        # when a transaction starts, so a transaction that reads then writes waits its turn instead of
        # failing at once with « database is locked ».
        'OPTIONS': {'timeout': 20, 'transaction_mode': 'IMMEDIATE'},
    }
}

AUTH_USER_MODEL = 'accounts.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 8}},
]

LANGUAGE_CODE = 'fr'
TIME_ZONE = 'Africa/Tunis'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'
DATA_UPLOAD_MAX_MEMORY_SIZE = 15 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 15 * 1024 * 1024
MAX_UPLOAD_FILES = 12

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'


def throttle(name, default):
    return os.getenv(f'THROTTLE_{name.upper()}', default)


REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': ['rest_framework_simplejwt.authentication.JWTAuthentication'],
    'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated'],
    'DEFAULT_THROTTLE_CLASSES': ['common.throttling.ReadOrWriteThrottle', 'common.throttling.BurstAnonThrottle'],
    'DEFAULT_THROTTLE_RATES': {
        'burst_anon': throttle('burst_anon', '60/min'),
        'burst_user': throttle('burst_user', '120/min'),
        'read_user': throttle('read_user', '600/min'),
        'login': throttle('login', '20/min'),
        'token_refresh': throttle('token_refresh', '60/min'),
        'heavy': throttle('heavy', '20/min'),
    },
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
}

CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = env_list('CORS_ALLOWED_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173')

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'root': {'handlers': ['console'], 'level': 'INFO'},
}
