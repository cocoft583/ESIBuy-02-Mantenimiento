package es.uclm.esibuy.products.model;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("products")
public class Product {

    @Id
    private String id;

    private String name;
    private List<String> categoryIds;
    private int stock;
    private String description;
    private BigDecimal price;
    private BigDecimal discount;
    private BigDecimal premiumDiscount;
    private String imageUrl;
    private String imageFileId;
    private String imageContentType;
    private boolean available;
    private boolean premiumOnly;
    // Creado oculto y todavía sin anunciar como producto nuevo (HU28). Los guardados antes de
    // existir este campo lo leen como false y no se anuncian al activarse
    private boolean newProductAlertPending;
    private String sellerId;
    private Double rating;
    private int reviewCount;

    protected Product() {
    }

    public Product(ProductDetails details) {
        this.name = details.name();
        this.categoryIds = details.categoryIds() != null
                ? List.copyOf(details.categoryIds())
                : List.of();
        this.stock = details.stock();
        this.description = details.description();
        this.price = details.price();
        this.discount = details.discount();
        this.premiumDiscount = details.premiumDiscount();
        this.imageUrl = details.imageUrl();
        this.available = details.available();
        this.sellerId = details.sellerId();
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public List<String> getCategoryIds() {
        return categoryIds;
    }

    public int getStock() {
        return stock;
    }

    public String getDescription() {
        return description;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public BigDecimal getDiscount() {
        return discount;
    }

    public BigDecimal getPremiumDiscount() {
        return premiumDiscount;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public String getImageFileId() {
        return imageFileId;
    }

    public void setImageFileId(String imageFileId) {
        this.imageFileId = imageFileId;
    }

    public String getImageContentType() {
        return imageContentType;
    }

    public void setImageContentType(String imageContentType) {
        this.imageContentType = imageContentType;
    }

    public boolean isAvailable() {
        return available;
    }

    public void setAvailable(boolean available) {
        this.available = available;
    }

    public String getSellerId() {
        return sellerId;
    }

    public void setId(String id) {
        this.id = id;
    }

    public void setName(String name) {
        this.name = name;
    }

    public void setCategoryIds(List<String> categoryIds) {
        this.categoryIds = categoryIds != null ? List.copyOf(categoryIds) : List.of();
    }

    public void setStock(int stock) {
        this.stock = stock;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public void setPrice(BigDecimal price) {
        this.price = price;
    }

    public void setDiscount(BigDecimal discount) {
        this.discount = discount;
    }

    public void setPremiumDiscount(BigDecimal premiumDiscount) {
        this.premiumDiscount = premiumDiscount;
    }

    public boolean isPremiumOnly() {
        return premiumOnly;
    }

    public void setPremiumOnly(boolean premiumOnly) {
        this.premiumOnly = premiumOnly;
    }

    public boolean isNewProductAlertPending() {
        return newProductAlertPending;
    }

    public void setNewProductAlertPending(boolean newProductAlertPending) {
        this.newProductAlertPending = newProductAlertPending;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public void setSellerId(String sellerId) {
        this.sellerId = sellerId;
    }

    public Double getRating() {
        return reviewCount > 0 ? rating : null;
    }

    public void setRating(Double rating) {
        this.rating = rating;
    }

    public int getReviewCount() {
        return reviewCount;
    }

    public void addRating(int newRating) {
        Double previousRating = getRating();
        double previousTotal = previousRating == null ? 0.0 : previousRating * reviewCount;
        this.rating = (previousTotal + newRating) / (reviewCount + 1);
        reviewCount++;
    }

    public void updateDetails(ProductDetails details) {
        this.name = details.name();
        this.categoryIds = details.categoryIds() != null
                ? List.copyOf(details.categoryIds())
                : List.of();
        this.stock = details.stock();
        this.description = details.description();
        this.price = details.price();
        this.discount = details.discount();
        this.premiumDiscount = details.premiumDiscount();
        this.imageUrl = details.imageUrl();
        this.available = details.available();
    }
}
