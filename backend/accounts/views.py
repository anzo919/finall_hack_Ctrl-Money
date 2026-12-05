from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from common.models import audit
from common.throttling import LoginRateThrottle, TokenRefreshRateThrottle

from .serializers import PhoneTokenSerializer, RegisterSerializer, UserSerializer


class LoginView(TokenObtainPairView):
    serializer_class = PhoneTokenSerializer
    throttle_classes = [LoginRateThrottle]


class RefreshView(TokenRefreshView):
    throttle_classes = [TokenRefreshRateThrottle]


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        audit(user, 'account.registered', user, role=user.role)
        token = PhoneTokenSerializer.get_token(user)
        return Response(
            {'user': UserSerializer(user).data, 'access': str(token.access_token), 'refresh': str(token)},
            status=status.HTTP_201_CREATED,
        )


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class UserLookupView(APIView):
    """Find a person by phone to invite them (garant, group). Returns only a name and a role."""

    def get(self, request):
        from .models import User, normalize_phone

        phone = normalize_phone(request.query_params.get('phone', ''))
        user = User.objects.filter(phone=phone).exclude(pk=request.user.pk).first()
        if not user:
            return Response({'detail': 'Aucun compte avec ce numéro.'}, status=404)
        return Response({'id': user.id, 'name': user.display_name, 'role': user.role, 'region': user.region})
