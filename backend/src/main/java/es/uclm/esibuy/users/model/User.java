package es.uclm.esibuy.users.model;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("users")
public class User {

    @Id
    private String id;

    @Indexed(unique = true)
    private String email;

    private String firstName;
    private String lastName;
    private String nationalId;
    private String phone;
    private String passwordHash;
    private String profileImage;
    private UserRole role;
    private boolean active;
    private boolean blocked;
    private Instant createdAt;

    private ClientProfile clientProfile;
    private SellerProfile sellerProfile;
    private AdminProfile adminProfile;

    private String totpSecret;
    // Clave de la app nueva hasta que se confirma; mientras tanto vale la de totpSecret
    private String pendingTotpSecret;
    private boolean totpEnabled = false;
    private long totpLastUsedStep;
    // Solo el hash BCrypt de cada código: el código en claro se enseña una vez, al generarlo
    private List<String> backupCodeHashes = new ArrayList<>();
    private boolean emailOtpEnabled = false;
    private int sessionVersion;

    protected User() {
    }

    public User(String email, String firstName, String lastName, UserRole role) {
        this.email = email;
        this.firstName = firstName;
        this.lastName = lastName;
        this.role = role;
        this.active = role == UserRole.ADMIN;
        this.blocked = false;
        this.createdAt = Instant.now();
    }

    public String getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getFirstName() {
        return firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public String getNationalId() {
        return nationalId;
    }

    public String getPhone() {
        return phone;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getProfileImage() {
        return profileImage;
    }

    public UserRole getRole() {
        return role;
    }

    public boolean isActive() {
        return active;
    }

    public boolean isBlocked() {
        return blocked;
    }

    public void setBlocked(boolean blocked) {
        this.blocked = blocked;
    }

    public int getSessionVersion() {
        return sessionVersion;
    }

    // Invalida todas las sesiones abiertas: el filtro rechaza las de una versión anterior
    public void revokeSessions() {
        sessionVersion++;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public ClientProfile getClientProfile() {
        return clientProfile;
    }

    public SellerProfile getSellerProfile() {
        return sellerProfile;
    }

    public AdminProfile getAdminProfile() {
        return adminProfile;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public void setNationalId(String nationalId) {
        this.nationalId = nationalId;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public void setProfileImage(String profileImage) {
        this.profileImage = profileImage;
    }

    public void setRole(UserRole role) {
        this.role = role;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public void setClientProfile(ClientProfile clientProfile) {
        this.clientProfile = clientProfile;
    }

    public void setSellerProfile(SellerProfile sellerProfile) {
        this.sellerProfile = sellerProfile;
    }

    public void setAdminProfile(AdminProfile adminProfile) {
        this.adminProfile = adminProfile;
    }

    public String getTotpSecret() {
        return totpSecret;
    }

    public void setTotpSecret(String totpSecret) {
        this.totpSecret = totpSecret;
    }

    public String getPendingTotpSecret() {
        return pendingTotpSecret;
    }

    public void setPendingTotpSecret(String pendingTotpSecret) {
        this.pendingTotpSecret = pendingTotpSecret;
    }

    public boolean isTotpEnabled() {
        return totpEnabled;
    }

    public void setTotpEnabled(boolean totpEnabled) {
        this.totpEnabled = totpEnabled;
    }

    public long getTotpLastUsedStep() {
        return totpLastUsedStep;
    }

    public void setTotpLastUsedStep(long totpLastUsedStep) {
        this.totpLastUsedStep = totpLastUsedStep;
    }

    public List<String> getBackupCodeHashes() {
        return backupCodeHashes;
    }

    public void setBackupCodeHashes(List<String> backupCodeHashes) {
        this.backupCodeHashes = backupCodeHashes;
    }

    public boolean isEmailOtpEnabled() {
        return emailOtpEnabled;
    }

    public void setEmailOtpEnabled(boolean emailOtpEnabled) {
        this.emailOtpEnabled = emailOtpEnabled;
    }
}
