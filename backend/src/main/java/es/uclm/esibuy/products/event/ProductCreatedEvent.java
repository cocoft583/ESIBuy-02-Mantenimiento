package es.uclm.esibuy.products.event;

import java.util.List;

/**
 * Hay un producto nuevo (HU28). Se publica después de guardarlo al crearlo y, si se creó oculto,
 * otra vez en su primera activación; en el resto de ediciones no (RN-17, RN-18). Lleva las
 * categorías para saber a quién avisar.
 */
public record ProductCreatedEvent(ProductSnapshot product, List<String> categoryIds) {

    public ProductCreatedEvent {
        categoryIds = categoryIds == null ? List.of() : List.copyOf(categoryIds);
    }
}
