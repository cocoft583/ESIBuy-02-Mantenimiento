package es.uclm.esibuy.products.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.mongodb.gridfs.GridFsTemplate;

import es.uclm.esibuy.categories.model.Category;
import es.uclm.esibuy.categories.repository.CategoryRepository;
import es.uclm.esibuy.products.dto.ProductCreateRequest;
import es.uclm.esibuy.products.event.ProductCreatedEvent;
import es.uclm.esibuy.products.model.Product;
import es.uclm.esibuy.products.repository.ProductCatalogRepository;
import es.uclm.esibuy.products.repository.ProductRepository;
import es.uclm.esibuy.users.model.User;
import es.uclm.esibuy.users.model.UserRole;
import es.uclm.esibuy.users.repository.UserRepository;

// El vendedor y las categorías se preparan para todos los casos, aunque no todos usen ambos
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ProductFirstActivationTest {

    private static final String SELLER_EMAIL = "seller@example.com";
    private static final String PRODUCT_ID = "product-id";
    private static final String CATEGORY_ID = "category-id";
    private static final String OTHER_CATEGORY_ID = "other-category-id";

    @Mock
    private ProductRepository productRepository;

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private GridFsTemplate gridFsTemplate;

    @Mock
    private ProductCatalogRepository productCatalogRepository;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    private ProductService productService;

    @BeforeEach
    void setUp() {
        productService = new ProductService(productRepository, categoryRepository, userRepository,
                gridFsTemplate, productCatalogRepository, eventPublisher);

        User seller = mock(User.class);
        when(seller.getId()).thenReturn("seller-id");
        when(seller.getRole()).thenReturn(UserRole.SELLER);
        when(userRepository.findByEmailIgnoreCase(SELLER_EMAIL)).thenReturn(Optional.of(seller));
        when(categoryRepository.findAllById(List.of(CATEGORY_ID)))
                .thenReturn(List.of(new Category(CATEGORY_ID, "Electrónica")));
        when(categoryRepository.findAllById(List.of(OTHER_CATEGORY_ID)))
                .thenReturn(List.of(new Category(OTHER_CATEGORY_ID, "Hogar")));
        when(productRepository.save(any(Product.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private ProductCreateRequest request(boolean available, int stock) {
        ProductCreateRequest request = new ProductCreateRequest();
        request.setName("Auriculares");
        request.setCategoryIds(List.of(CATEGORY_ID));
        request.setPrice(new BigDecimal("25.41"));
        request.setStock(stock);
        request.setAvailable(available);
        return request;
    }

    /** Da de alta un producto y deja preparado el repositorio para editarlo después. */
    private Product created(boolean available, int stock) {
        Product product = productService.createProduct(request(available, stock), SELLER_EMAIL);
        product.setId(PRODUCT_ID);
        when(productRepository.findById(PRODUCT_ID)).thenReturn(Optional.of(product));
        return product;
    }

    private List<ProductCreatedEvent> newProductEvents() {
        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeast(0)).publishEvent(captor.capture());
        return captor.getAllValues().stream()
                .filter(ProductCreatedEvent.class::isInstance)
                .map(ProductCreatedEvent.class::cast)
                .toList();
    }

    @Test
    @DisplayName("HU28: un alta desactivada no avisa y deja el aviso pendiente")
    void creatingAHiddenProductDoesNotAnnounceIt() {
        Product product = created(false, 5);

        assertThat(product.isNewProductAlertPending()).isTrue();
        // El alta sigue publicando su evento, pero marcado como no disponible: el escuchador no avisa
        assertThat(newProductEvents()).noneMatch(event -> event.product().available());
    }

    @Test
    @DisplayName("HU28: la primera activación desde la edición avisa del producto nuevo")
    void theFirstActivationByEditingAnnouncesTheProduct() {
        Product product = created(false, 5);

        productService.updateProduct(PRODUCT_ID, request(true, 5), SELLER_EMAIL);

        assertThat(newProductEvents()).filteredOn(event -> event.product().available()).hasSize(1);
        assertThat(product.isNewProductAlertPending()).isFalse();
    }

    @Test
    @DisplayName("HU28: la primera activación desde la edición con imagen también avisa")
    void theFirstActivationByEditingWithImageAnnouncesTheProduct() {
        Product product = created(false, 5);

        productService.updateProductWithImage(PRODUCT_ID, request(true, 5), null, SELLER_EMAIL);

        assertThat(newProductEvents()).filteredOn(event -> event.product().available()).hasSize(1);
        assertThat(product.isNewProductAlertPending()).isFalse();
    }

    @Test
    @DisplayName("HU28: la primera activación desde el cambio de estado también avisa")
    void theFirstActivationByChangingTheStatusAnnouncesTheProduct() {
        Product product = created(false, 5);

        productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL);

        assertThat(newProductEvents()).filteredOn(event -> event.product().available()).hasSize(1);
        assertThat(product.isNewProductAlertPending()).isFalse();
    }

    @Test
    @DisplayName("HU28: la primera activación avisa aunque el producto no tenga stock")
    void theFirstActivationWithoutStockAlsoAnnouncesTheProduct() {
        created(false, 0);

        productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL);

        assertThat(newProductEvents()).filteredOn(event -> event.product().available()).hasSize(1);
    }

    @Test
    @DisplayName("HU28: el aviso lleva las categorías y la exclusividad que tiene al activarse")
    void theAnnouncementUsesTheValuesAtActivation() {
        created(false, 5);
        ProductCreateRequest activation = request(true, 5);
        activation.setCategoryIds(List.of(OTHER_CATEGORY_ID));
        activation.setPremiumOnly(true);

        productService.updateProduct(PRODUCT_ID, activation, SELLER_EMAIL);

        ProductCreatedEvent event = newProductEvents().stream()
                .filter(published -> published.product().available())
                .findFirst()
                .orElseThrow();
        assertThat(event.categoryIds()).containsExactly(OTHER_CATEGORY_ID);
        assertThat(event.product().premiumOnly()).isTrue();
    }

    @Test
    @DisplayName("HU28: ocultar y volver a mostrar no repite el aviso")
    void hidingAndShowingAgainDoesNotRepeatTheAnnouncement() {
        created(false, 5);

        productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL);
        productService.updateProductStatus(PRODUCT_ID, false, SELLER_EMAIL);
        productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL);

        assertThat(newProductEvents()).filteredOn(event -> event.product().available()).hasSize(1);
    }

    @Test
    @DisplayName("HU28: editar un producto que sigue oculto no avisa y conserva el aviso pendiente")
    void editingWhileHiddenKeepsTheAnnouncementPending() {
        Product product = created(false, 5);

        productService.updateProduct(PRODUCT_ID, request(false, 9), SELLER_EMAIL);

        assertThat(newProductEvents()).noneMatch(event -> event.product().available());
        assertThat(product.isNewProductAlertPending()).isTrue();
    }

    @Test
    @DisplayName("HU28: un alta visible avisa una sola vez, también si después se oculta y se muestra")
    void aVisibleProductIsAnnouncedOnlyOnCreation() {
        Product product = created(true, 5);

        productService.updateProductStatus(PRODUCT_ID, false, SELLER_EMAIL);
        productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL);

        assertThat(product.isNewProductAlertPending()).isFalse();
        assertThat(newProductEvents()).hasSize(1);
    }

    @Test
    @DisplayName("HU28: un producto que ya estaba oculto antes de este cambio no avisa al activarse")
    void aProductWithoutTheMarkIsNotAnnounced() {
        // Como los que ya hay guardados: sin la marca de aviso pendiente
        Product product = created(true, 5);
        product.setAvailable(false);

        productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL);

        assertThat(newProductEvents()).hasSize(1);
    }

    @Test
    @DisplayName("HU28: si el guardado de la activación falla no se avisa")
    void nothingIsAnnouncedWhenSavingTheActivationFails() {
        created(false, 5);
        when(productRepository.save(any(Product.class))).thenThrow(new IllegalStateException("Mongo caído"));

        assertThatThrownBy(() -> productService.updateProductStatus(PRODUCT_ID, true, SELLER_EMAIL))
                .isInstanceOf(IllegalStateException.class);

        assertThat(newProductEvents()).noneMatch(event -> event.product().available());
        verify(eventPublisher, never()).publishEvent(any(es.uclm.esibuy.products.event.ProductChangedEvent.class));
    }
}
