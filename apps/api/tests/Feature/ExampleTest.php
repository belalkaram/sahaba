<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * Root endpoint returns minimal JSON health status without framework details.
     */
    public function test_the_application_returns_a_successful_response(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200)
            ->assertExactJson(['status' => 'ok']);

        $this->assertStringNotContainsString('Laravel', $response->getContent());
    }
}
