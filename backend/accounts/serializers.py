from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import REGIONS, normalize_phone

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='display_name', read_only=True)
    institution = serializers.SerializerMethodField()
    wallet = serializers.SerializerMethodField()
    garant = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'name', 'first_name', 'last_name', 'phone', 'email', 'cin', 'region', 'activity', 'role', 'institution',
                  'wallet', 'garant']
        read_only_fields = ['id', 'phone', 'role', 'institution', 'wallet', 'garant']

    def get_wallet(self, user):
        """The Kashy wallet tied to the account. People and charities must link one before using the app."""
        if user.role == User.ROLE_LENDER:
            return None
        p = getattr(user, 'profile', None)
        linked = bool(p and p.kashy_status == 'linked')
        return {'status': 'linked' if linked else 'none', 'wallet_id': p.kashy_wallet_id if linked else ''}

    def get_garant(self, user):
        """Status of the person's garant label: none, draft, pending, active or rejected."""
        g = getattr(user, 'garant_profile', None)
        return g.status if g else 'none'

    def get_institution(self, user):
        inst = user.institution
        return {'id': inst.id, 'name': inst.name, 'initials': inst.initials} if inst else None


class RegisterSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=60)
    last_name = serializers.CharField(max_length=60)
    cin = serializers.RegexField(r'^\d{8}$', error_messages={'invalid': 'La CIN contient 8 chiffres.'})
    phone = serializers.CharField(max_length=20)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=8)
    region = serializers.ChoiceField(choices=REGIONS, required=False, allow_blank=True)
    activity = serializers.CharField(max_length=120, required=False, allow_blank=True)
    role = serializers.ChoiceField(choices=User.SIGNUP_ROLES, default=User.ROLE_BORROWER)

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if len(phone) != 8:
            raise serializers.ValidationError('Numéro tunisien à 8 chiffres attendu.')
        if User.objects.filter(phone=phone).exists():
            raise serializers.ValidationError('Un compte existe déjà avec ce numéro.')
        return phone

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, data):
        password = data.pop('password')
        user = User(username=data['phone'], **data)
        user.set_password(password)
        user.save()
        return user


class PhoneTokenSerializer(TokenObtainPairSerializer):
    """Log in with phone + password. The JWT carries the role so the SPA can route before /me loads."""

    def validate(self, attrs):
        attrs[self.username_field] = normalize_phone(attrs.get(self.username_field, ''))
        return super().validate(attrs)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['role'] = user.role
        token['name'] = user.display_name
        return token
